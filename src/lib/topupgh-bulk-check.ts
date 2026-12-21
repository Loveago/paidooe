import { prisma } from "./prisma";
import { getTopUpGhClient } from "./provider-apis/router";
import { normalizeGhanaPhoneNumber, isValidGhanaPhoneNumber } from "./phone-utils";

export const TOPUPGH_BULK_BATCH_SIZE = 500;
export const TOPUPGH_DEFAULT_REQUESTS_PER_MINUTE = 5;
export const TOPUPGH_UPLOAD_CHUNK_SIZE = 25_000;
export const TOPUPGH_VERIFIED_TAG = "GH Connect verified by GH Connect";
export const TOPUPGH_SOURCE = "TOPUPGH_API";

/**
 * Extracts, normalizes, and deduplicates Ghana phone numbers from arbitrary text/CSV.
 */
export function extractNormalizedGhanaNumbers(rawText: string): string[] {
  const seen = new Set<string>();
  const tokens = rawText.split(/[\s,;|]+/);
  for (const token of tokens) {
    const cleaned = token.replace(/[^\d+]/g, "").trim();
    if (!cleaned || cleaned.length < 9) continue;
    const normalized = normalizeGhanaPhoneNumber(cleaned);
    if (isValidGhanaPhoneNumber(normalized)) {
      seen.add(normalized);
    }
  }
  return Array.from(seen);
}

/**
 * Computes the minimum interval between requests (in ms) for a given req/min target.
 * For 10 req/min => 6,000 ms (6 seconds per 500-number request = 5,000 numbers/minute).
 */
export function getIntervalMsForRate(requestsPerMinute: number): number {
  const safe = Math.min(10, Math.max(1, Math.floor(requestsPerMinute || TOPUPGH_DEFAULT_REQUESTS_PER_MINUTE)));
  return Math.ceil(60_000 / safe);
}

/**
 * Recomputes and persists exact counters for a bulk check job from its items table.
 */
export async function refreshBulkCheckJobCounts(jobId: string) {
  const grouped = await prisma.topUpGhBulkCheckItem.groupBy({
    by: ["status"],
    where: { jobId },
    _count: { _all: true },
  });

  let pending = 0;
  let processing = 0;
  let accepted = 0;
  let unverified = 0;
  let skipped = 0;
  let error = 0;

  for (const row of grouped) {
    const c = row._count._all;
    if (row.status === "PENDING") pending += c;
    else if (row.status === "PROCESSING") processing += c;
    else if (row.status === "ACCEPTED") accepted += c;
    else if (row.status === "UNVERIFIED") unverified += c;
    else if (row.status === "SKIPPED") skipped += c;
    else if (row.status === "ERROR") error += c;
  }

  const total = pending + processing + accepted + unverified + skipped + error;
  const checked = accepted + unverified + error;
  const done = total > 0 && pending === 0 && processing === 0;

  const existing = await prisma.topUpGhBulkCheckJob.findUnique({
    where: { id: jobId },
  });

  // If the job is already completed and its queue items were auto-cleaned,
  // keep the persisted summary counts intact instead of zeroing them out.
  if (total === 0 && existing?.status === "COMPLETED") {
    return existing;
  }

  const nextStatus =
    done && existing && !["CANCELLED", "PAUSED"].includes(existing.status)
      ? "COMPLETED"
      : existing?.status ?? "QUEUED";

  const updatedJob = await prisma.topUpGhBulkCheckJob.update({
    where: { id: jobId },
    data: {
      totalNumbers: total,
      checkedCount: checked,
      acceptedCount: accepted,
      unverifiedCount: unverified,
      skippedCount: skipped,
      errorCount: error,
      status: nextStatus,
      ...(nextStatus === "COMPLETED" && !existing?.completedAt ? { completedAt: new Date() } : {}),
    },
  });

  // Once the job is finished and all accepted/unverified numbers have been saved
  // to AcceptedMtnNumber / BlockedMtnNumber, auto-delete the queue item rows to
  // free up PostgreSQL storage (the summary record stays in Job History).
  if (nextStatus === "COMPLETED" && total > 0) {
    await prisma.topUpGhBulkCheckItem.deleteMany({
      where: { jobId },
    });
  }

  return updatedJob;
}

/**
 * Saves a batch of accepted/unverified results directly into AcceptedMtnNumber / BlockedMtnNumber.
 */
async function persistVerificationResults(
  acceptedNumbers: string[],
  unverifiedNumbers: string[]
) {
  const now = new Date();

  if (acceptedNumbers.length > 0) {
    await prisma.acceptedMtnNumber.createMany({
      data: acceptedNumbers.map((num) => ({
        number: num,
        normalizedNumber: num,
        source: TOPUPGH_SOURCE,
        verifiedAt: now,
        verifiedBy: TOPUPGH_VERIFIED_TAG,
      })),
      skipDuplicates: true,
    });

    // Update any existing BlockedMtnNumber records for numbers that are now accepted
    await prisma.blockedMtnNumber.updateMany({
      where: { normalizedNumber: { in: acceptedNumbers } },
      data: { status: "ACCEPTED", lastSeenAt: now },
    });
  }

  if (unverifiedNumbers.length > 0) {
    await prisma.blockedMtnNumber.createMany({
      data: unverifiedNumbers.map((num) => ({
        number: num,
        normalizedNumber: num,
        status: "UNVERIFIED",
        firstSeenAt: now,
        lastSeenAt: now,
        orderCount: 0,
      })),
      skipDuplicates: true,
    });
  }
}

export interface ProcessTickResult {
  processed: boolean;
  jobId?: string;
  batchSize?: number;
  accepted?: number;
  unverified?: number;
  skipped?: number;
  rateLimited?: boolean;
  waitMs?: number;
  message?: string;
}

/**
 * Claims and processes ONE batch (up to 500 numbers) of the oldest active RUNNING job.
 * Safe to invoke from a VPS cron / worker script or admin polling — uses atomic DB locking
 * so multiple PM2 workers never double-fire or exceed the configured req/min rate limit.
 */
export async function processNextTopUpGhBulkCheckBatch(
  preferredJobId?: string
): Promise<ProcessTickResult> {
  const now = new Date();

  // Recover any stale PROCESSING rows left behind by a hard crash (> 2 minutes old)
  const staleCutoff = new Date(now.getTime() - 120_000);
  await prisma.topUpGhBulkCheckItem.updateMany({
    where: {
      status: "PROCESSING",
      checkedAt: { lt: staleCutoff },
    },
    data: { status: "PENDING", checkedAt: null },
  });

  const job = await prisma.topUpGhBulkCheckJob.findFirst({
    where: {
      ...(preferredJobId ? { id: preferredJobId } : {}),
      status: "RUNNING",
      OR: [{ nextRunAt: null }, { nextRunAt: { lte: now } }],
    },
    orderBy: [{ startedAt: "asc" }, { createdAt: "asc" }],
  });

  if (!job) {
    return { processed: false, message: "No RUNNING job is ready for the next batch." };
  }

  const intervalMs = getIntervalMsForRate(job.requestsPerMinute);
  const nextSlot = new Date(now.getTime() + intervalMs);

  // Atomically reserve this job's rate-limit slot so concurrent workers skip it
  const reserved = await prisma.topUpGhBulkCheckJob.updateMany({
    where: {
      id: job.id,
      status: "RUNNING",
      OR: [{ nextRunAt: null }, { nextRunAt: { lte: now } }],
    },
    data: {
      nextRunAt: nextSlot,
      lastRunAt: now,
    },
  });

  if (reserved.count === 0) {
    return { processed: false, jobId: job.id, message: "Slot already claimed by another worker." };
  }

  // Fetch up to 500 PENDING items
  const pendingItems = await prisma.topUpGhBulkCheckItem.findMany({
    where: { jobId: job.id, status: "PENDING" },
    select: { id: true, normalizedNumber: true },
    orderBy: { createdAt: "asc" },
    take: TOPUPGH_BULK_BATCH_SIZE,
  });

  if (pendingItems.length === 0) {
    await refreshBulkCheckJobCounts(job.id);
    return { processed: false, jobId: job.id, message: "No pending items remaining; job finalized." };
  }

  const pendingIds = pendingItems.map((i) => i.id);
  const claimedAt = new Date();

  await prisma.topUpGhBulkCheckItem.updateMany({
    where: { id: { in: pendingIds }, status: "PENDING" },
    data: { status: "PROCESSING", checkedAt: claimedAt },
  });

  // Optionally skip numbers already verified by TopUpGH
  let toCheck = pendingItems;
  let skippedCount = 0;

  if (job.skipAlreadyAccepted) {
    const existingAccepted = await prisma.acceptedMtnNumber.findMany({
      where: {
        normalizedNumber: { in: pendingItems.map((i) => i.normalizedNumber) },
        source: TOPUPGH_SOURCE,
      },
      select: { normalizedNumber: true },
    });

    if (existingAccepted.length > 0) {
      const acceptedSet = new Set(existingAccepted.map((r) => r.normalizedNumber));
      const skipIds = pendingItems.filter((i) => acceptedSet.has(i.normalizedNumber)).map((i) => i.id);
      if (skipIds.length > 0) {
        await prisma.topUpGhBulkCheckItem.updateMany({
          where: { id: { in: skipIds } },
          data: { status: "SKIPPED", reason: "Already verified by TopUpGH", checkedAt: new Date() },
        });
        skippedCount = skipIds.length;
        toCheck = pendingItems.filter((i) => !acceptedSet.has(i.normalizedNumber));
      }
    }
  }

  if (toCheck.length === 0) {
    // Nothing needed an API call — release nextRunAt immediately so the next batch can proceed
    await prisma.topUpGhBulkCheckJob.update({
      where: { id: job.id },
      data: {
        skippedCount: { increment: skippedCount },
        nextRunAt: new Date(),
        lastError: null,
      },
    });
    await refreshBulkCheckJobCounts(job.id);
    return {
      processed: true,
      jobId: job.id,
      batchSize: 0,
      accepted: 0,
      unverified: 0,
      skipped: skippedCount,
    };
  }

  const client = await getTopUpGhClient();
  if (!client.isConfigured) {
    // Return items to PENDING and pause the job
    await prisma.topUpGhBulkCheckItem.updateMany({
      where: { id: { in: toCheck.map((i) => i.id) } },
      data: { status: "PENDING", checkedAt: null },
    });
    await prisma.topUpGhBulkCheckJob.update({
      where: { id: job.id },
      data: {
        status: "PAUSED",
        lastError: "TopUpGH API key/secret is not configured.",
        nextRunAt: null,
      },
    });
    return {
      processed: false,
      jobId: job.id,
      message: "TopUpGH API key/secret is not configured.",
    };
  }

  try {
    // Call POST /beneficiaries/check with up to 500 numbers.
    // Disable inner retries so the bulk worker owns rate-limit pacing in one place
    // (avoids double backoff on HTTP 429).
    const result = await client.checkBeneficiariesBulk(
      toCheck.map((i) => i.normalizedNumber),
      { maxRateLimitRetries: 0 }
    );

    const acceptedSet = new Set(result.validNumbers.map((n) => normalizeGhanaPhoneNumber(n)));
    const invalidSet = new Set(result.invalidNumbers.map((n) => normalizeGhanaPhoneNumber(n)));

    const acceptedNums: string[] = [];
    const unverifiedNums: string[] = [];
    const acceptedIds: string[] = [];
    const unverifiedIds: string[] = [];
    const errorIds: string[] = [];

    for (const item of toCheck) {
      if (acceptedSet.has(item.normalizedNumber)) {
        acceptedNums.push(item.normalizedNumber);
        acceptedIds.push(item.id);
      } else if (invalidSet.has(item.normalizedNumber)) {
        unverifiedNums.push(item.normalizedNumber);
        unverifiedIds.push(item.id);
      } else {
        errorIds.push(item.id);
      }
    }

    const doneAt = new Date();
    if (acceptedIds.length > 0) {
      await prisma.topUpGhBulkCheckItem.updateMany({
        where: { id: { in: acceptedIds } },
        data: { status: "ACCEPTED", reason: null, checkedAt: doneAt },
      });
    }
    if (unverifiedIds.length > 0) {
      await prisma.topUpGhBulkCheckItem.updateMany({
        where: { id: { in: unverifiedIds } },
        data: { status: "UNVERIFIED", reason: "Rejected by TopUpGH", checkedAt: doneAt },
      });
    }
    if (errorIds.length > 0) {
      await prisma.topUpGhBulkCheckItem.updateMany({
        where: { id: { in: errorIds } },
        data: { status: "ERROR", reason: "No result returned by TopUpGH", checkedAt: doneAt },
      });
    }

    await persistVerificationResults(acceptedNums, unverifiedNums);

    await prisma.topUpGhBulkCheckJob.update({
      where: { id: job.id },
      data: {
        checkedCount: { increment: acceptedIds.length + unverifiedIds.length + errorIds.length },
        acceptedCount: { increment: acceptedIds.length },
        unverifiedCount: { increment: unverifiedIds.length },
        skippedCount: { increment: skippedCount },
        errorCount: { increment: errorIds.length },
        lastError: null,
      },
    });

    // Check if any PENDING items remain; if not, mark COMPLETED
    const remaining = await prisma.topUpGhBulkCheckItem.count({
      where: { jobId: job.id, status: "PENDING" },
    });
    if (remaining === 0) {
      await refreshBulkCheckJobCounts(job.id);
    }

    return {
      processed: true,
      jobId: job.id,
      batchSize: toCheck.length,
      accepted: acceptedIds.length,
      unverified: unverifiedIds.length,
      skipped: skippedCount,
    };
  } catch (err: any) {
    const status = typeof err?.status === "number" ? err.status : undefined;
    const msg = err?.message || "TopUpGH bulk check request failed";

    // On 429 or transient errors, return items to PENDING so nothing is lost!
    await prisma.topUpGhBulkCheckItem.updateMany({
      where: { id: { in: toCheck.map((i) => i.id) } },
      data: { status: "PENDING", checkedAt: null },
    });

    const isRateLimit = status === 429;
    const headerWait =
      typeof err?.rateLimitDelayMs === "number" && Number.isFinite(err.rateLimitDelayMs)
        ? err.rateLimitDelayMs
        : undefined;
    const backoffMs = isRateLimit
      ? Math.min(65_000, Math.max(10_000, headerWait ?? 15_000))
      : 15_000;

    await prisma.topUpGhBulkCheckJob.update({
      where: { id: job.id },
      data: {
        nextRunAt: new Date(Date.now() + backoffMs),
        lastError: isRateLimit
          ? `Rate limited (HTTP 429). Waiting ${Math.ceil(backoffMs / 1000)}s before resuming.`
          : msg,
        ...(status === 401 || status === 403 ? { status: "PAUSED" } : {}),
      },
    });

    return {
      processed: false,
      jobId: job.id,
      rateLimited: isRateLimit,
      waitMs: backoffMs,
      message: msg,
    };
  }
}
