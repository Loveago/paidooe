import { prisma } from "@/lib/prisma";
import { normalizeGhanaPhoneNumber } from "@/lib/mtn-verification";
import { getProviderRoutingConfig } from "@/lib/provider-apis/router";
import { TopUpGhClient } from "@/lib/provider-apis/topupgh";
import {
  TOPUPGH_BULK_BATCH_SIZE,
  TOPUPGH_SOURCE,
  TOPUPGH_VERIFIED_TAG,
} from "@/lib/topupgh-bulk-check";

const ENABLED_KEY = "verification_request_auto_scan_enabled";
const LAST_SCAN_AT_KEY = "verification_request_last_scan_at";
const LAST_RESULT_KEY = "verification_request_last_scan_result";
const COOLDOWN_MAP_KEY = "verification_request_scan_cooldown_map";

// Strictly max 2 scans per minute (30s minimum gap), leaving 3/5 req/min free for other tasks
export const VERIFICATION_SCAN_INTERVAL_MS = 30_000;
// Don't endlessly re-scan numbers that TopUpGH hasn't verified yet
const NUMBER_RETRY_COOLDOWN_MS = 30 * 60_000; // 30 minutes
const MAX_COOLDOWN_MAP_ENTRIES = 5000;

export interface VerificationScanResult {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  scanned: number;
  verified: number;
  stillPending: number;
  scannedAt: string;
}

export async function isVerificationAutoScanEnabled(): Promise<boolean> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: ENABLED_KEY },
    select: { value: true },
  });
  // Defaults to ON automatically
  return row?.value !== "false";
}

export async function setVerificationAutoScanEnabled(enabled: boolean): Promise<boolean> {
  await prisma.systemSetting.upsert({
    where: { key: ENABLED_KEY },
    update: { value: enabled ? "true" : "false" },
    create: { key: ENABLED_KEY, value: enabled ? "true" : "false" },
  });
  return enabled;
}

export async function getVerificationScanStatus() {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: [ENABLED_KEY, LAST_SCAN_AT_KEY, LAST_RESULT_KEY] } },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const enabled = map.get(ENABLED_KEY) !== "false";
  const lastScanAt = map.get(LAST_SCAN_AT_KEY) || null;
  let lastResult: VerificationScanResult | null = null;
  const rawResult = map.get(LAST_RESULT_KEY);
  if (rawResult) {
    try {
      lastResult = JSON.parse(rawResult) as VerificationScanResult;
    } catch {
      lastResult = null;
    }
  }
  return {
    enabled,
    lastScanAt,
    lastResult,
    maxScansPerMinute: 2,
    batchSize: TOPUPGH_BULK_BATCH_SIZE,
  };
}

async function loadCooldownMap(): Promise<Record<string, number>> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: COOLDOWN_MAP_KEY },
    select: { value: true },
  });
  if (!row?.value) return {};
  try {
    const parsed = JSON.parse(row.value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, number>;
    }
  } catch {
    // ignore invalid JSON
  }
  return {};
}

async function saveCooldownMap(map: Record<string, number>, nowMs: number): Promise<void> {
  const cutoff = nowMs - NUMBER_RETRY_COOLDOWN_MS;
  const freshEntries = Object.entries(map)
    .filter(([, ts]) => typeof ts === "number" && ts > cutoff)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_COOLDOWN_MAP_ENTRIES);
  const pruned = Object.fromEntries(freshEntries);
  await prisma.systemSetting.upsert({
    where: { key: COOLDOWN_MAP_KEY },
    update: { value: JSON.stringify(pruned) },
    create: { key: COOLDOWN_MAP_KEY, value: JSON.stringify(pruned) },
  });
}

async function saveLastResult(result: VerificationScanResult): Promise<void> {
  await Promise.all([
    prisma.systemSetting.upsert({
      where: { key: LAST_SCAN_AT_KEY },
      update: { value: result.scannedAt },
      create: { key: LAST_SCAN_AT_KEY, value: result.scannedAt },
    }),
    prisma.systemSetting.upsert({
      where: { key: LAST_RESULT_KEY },
      update: { value: JSON.stringify(result) },
      create: { key: LAST_RESULT_KEY, value: JSON.stringify(result) },
    }),
  ]);
}

/**
 * Scans up to 500 pending MtnVerificationRequest numbers via TopUpGH.
 * - Automatic calls are strictly limited to at most 2 scans per minute (30s gap).
 * - Only marks valid numbers as VERIFIED (+ adds to AcceptedMtnNumber & marks
 *   any matching BlockedMtnNumber rows ACCEPTED).
 * - Never auto-adds unknown numbers to BlockedMtnNumber.
 */
export async function scanPendingVerificationRequests(opts?: {
  force?: boolean;
}): Promise<VerificationScanResult> {
  const force = Boolean(opts?.force);
  const now = new Date();
  const nowMs = now.getTime();
  const scannedAt = now.toISOString();

  if (!force) {
    const enabled = await isVerificationAutoScanEnabled();
    if (!enabled) {
      return {
        ok: true,
        skipped: true,
        reason: "Auto-scan is turned OFF",
        scanned: 0,
        verified: 0,
        stillPending: 0,
        scannedAt,
      };
    }

    const lastRow = await prisma.systemSetting.findUnique({
      where: { key: LAST_SCAN_AT_KEY },
      select: { value: true },
    });
    const lastMs = lastRow?.value ? Date.parse(lastRow.value) : 0;
    if (Number.isFinite(lastMs) && nowMs - lastMs < VERIFICATION_SCAN_INTERVAL_MS) {
      return {
        ok: true,
        skipped: true,
        reason: "Rate-limit cooldown (max 2 scans/min)",
        scanned: 0,
        verified: 0,
        stillPending: 0,
        scannedAt,
      };
    }
  }

  const config = await getProviderRoutingConfig();
  if (!config.topupgh.enabled || !config.topupgh.apiKey || !config.topupgh.apiSecret) {
    return {
      ok: false,
      skipped: true,
      reason: "TopUpGH is not enabled or configured",
      scanned: 0,
      verified: 0,
      stillPending: 0,
      scannedAt,
    };
  }

  // Automatic scan only picks up brand-new SUBMITTED requests so already-scanned
  // PROCESSING numbers are never re-scanned repeatedly. Manual "Scan Now" (force)
  // can still re-check both SUBMITTED and PROCESSING.
  const pendingRows = await prisma.mtnVerificationRequest.findMany({
    where: {
      status: force ? { in: ["SUBMITTED", "PROCESSING"] } : "SUBMITTED",
    },
    orderBy: { createdAt: "asc" },
    take: TOPUPGH_BULK_BATCH_SIZE * 4,
    select: { id: true, normalizedNumber: true },
  });

  if (pendingRows.length === 0) {
    return {
      ok: true,
      skipped: true,
      reason: "No pending verification requests",
      scanned: 0,
      verified: 0,
      stillPending: 0,
      scannedAt,
    };
  }

  const cooldownMap = force ? {} : await loadCooldownMap();
  const eligibleSet = new Set<string>();
  for (const row of pendingRows) {
    const norm = normalizeGhanaPhoneNumber(row.normalizedNumber);
    if (!norm || eligibleSet.has(norm)) continue;
    if (!force) {
      const lastChecked = cooldownMap[norm];
      if (typeof lastChecked === "number" && nowMs - lastChecked < NUMBER_RETRY_COOLDOWN_MS) {
        continue;
      }
    }
    eligibleSet.add(norm);
    if (eligibleSet.size >= TOPUPGH_BULK_BATCH_SIZE) break;
  }

  const numbersToScan = Array.from(eligibleSet);
  if (numbersToScan.length === 0) {
    return {
      ok: true,
      skipped: true,
      reason: "All pending numbers are waiting for retry cooldown",
      scanned: 0,
      verified: 0,
      stillPending: 0,
      scannedAt,
    };
  }

  // Stamp LAST_SCAN_AT before calling external API so concurrent worker ticks respect 2/min
  await prisma.systemSetting.upsert({
    where: { key: LAST_SCAN_AT_KEY },
    update: { value: scannedAt },
    create: { key: LAST_SCAN_AT_KEY, value: scannedAt },
  });

  const client = new TopUpGhClient(config.topupgh);
  const res = await client.checkBeneficiariesBulk(numbersToScan);
  const validSet = new Set(
    (res.validNumbers ?? [])
      .map((n: string) => normalizeGhanaPhoneNumber(n))
      .filter(Boolean)
  );

  const validList = numbersToScan.filter((n) => validSet.has(n));
  const stillPendingList = numbersToScan.filter((n) => !validSet.has(n));

  if (validList.length > 0) {
    await prisma.acceptedMtnNumber
      .createMany({
        data: validList.map((num) => ({
          number: num,
          normalizedNumber: num,
          source: TOPUPGH_SOURCE,
          verifiedBy: TOPUPGH_VERIFIED_TAG,
          verifiedAt: now,
        })),
        skipDuplicates: true,
      })
      .catch((err) => {
        console.error("Failed to insert verified numbers into AcceptedMtnNumber:", err);
        throw err;
      });

    await prisma.mtnVerificationRequest.updateMany({
      where: {
        normalizedNumber: { in: validList },
        status: { in: ["SUBMITTED", "PROCESSING"] },
      },
      data: {
        status: "VERIFIED",
        verifiedAt: now,
        processedAt: now,
      },
    });

    await prisma.blockedMtnNumber
      .updateMany({
        where: {
          normalizedNumber: { in: validList },
          status: { not: "ACCEPTED" },
        },
        data: { status: "ACCEPTED" },
      })
      .catch(() => {});
  }

  // Mark scanned-but-not-yet-accepted numbers as PROCESSING and record them
  // in BlockedMtnNumber (UNVERIFIED) so they appear in the unverified/blocked list.
  if (stillPendingList.length > 0) {
    await prisma.blockedMtnNumber
      .createMany({
        data: stillPendingList.map((num) => ({
          number: num,
          normalizedNumber: num,
          status: "UNVERIFIED",
          firstSeenAt: now,
          lastSeenAt: now,
          orderCount: 0,
        })),
        skipDuplicates: true,
      })
      .catch((err) => {
        console.error("Failed to insert unverified numbers into BlockedMtnNumber:", err);
      });

    await prisma.blockedMtnNumber
      .updateMany({
        where: {
          normalizedNumber: { in: stillPendingList },
          status: { in: ["SUBMITTED", "PROCESSING"] },
        },
        data: {
          status: "UNVERIFIED",
          lastSeenAt: now,
        },
      })
      .catch((err) => {
        console.error("Failed to update BlockedMtnNumber status to UNVERIFIED:", err);
      });

    await prisma.mtnVerificationRequest.updateMany({
      where: {
        normalizedNumber: { in: stillPendingList },
        status: "SUBMITTED",
      },
      data: {
        status: "PROCESSING",
        processedAt: now,
      },
    });
  }

  // Update per-number cooldown map for numbers not yet verified
  const fullCooldown = await loadCooldownMap();
  for (const num of validList) {
    delete fullCooldown[num];
  }
  for (const num of stillPendingList) {
    fullCooldown[num] = nowMs;
  }
  await saveCooldownMap(fullCooldown, nowMs);

  // Record a permanent audit trail job inside TopUpGH Bulk Number Verification
  // so every auto-scan and manual "Scan Now" appears cleanly in job history.
  try {
    const job = await prisma.topUpGhBulkCheckJob.create({
      data: {
        name: force
          ? "Verification Requests — Manual Scan"
          : "Verification Requests — Auto Scan",
        status: "COMPLETED",
        totalNumbers: numbersToScan.length,
        checkedCount: numbersToScan.length,
        acceptedCount: validList.length,
        unverifiedCount: stillPendingList.length,
        skippedCount: 0,
        errorCount: 0,
        requestsPerMinute: 2,
        skipAlreadyAccepted: false,
        lastRunAt: now,
        startedAt: now,
        completedAt: now,
        createdBy: force ? "admin:scan-now" : "auto-scanner",
      },
      select: { id: true },
    });

    const itemRows = [
      ...validList.map((num) => ({
        jobId: job.id,
        normalizedNumber: num,
        status: "ACCEPTED",
        reason: "Verified via TopUpGH verification-request scan",
        checkedAt: now,
      })),
      ...stillPendingList.map((num) => ({
        jobId: job.id,
        normalizedNumber: num,
        status: "UNVERIFIED",
        reason: "Not yet accepted by TopUpGH",
        checkedAt: now,
      })),
    ];

    if (itemRows.length > 0) {
      await prisma.topUpGhBulkCheckItem.createMany({
        data: itemRows,
        skipDuplicates: true,
      });
    }
  } catch (err) {
    console.error("Failed to record verification scan trail in TopUpGhBulkCheckJob:", err);
  }

  const summary: VerificationScanResult = {
    ok: true,
    scanned: numbersToScan.length,
    verified: validList.length,
    stillPending: stillPendingList.length,
    scannedAt,
  };
  await saveLastResult(summary);
  return summary;
}
