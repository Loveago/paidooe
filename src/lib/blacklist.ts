import { prisma } from "@/lib/prisma";

export const BLACKLIST_SETTING_KEY = "blacklisted_phone_numbers";

export interface BlacklistEntry {
  number: string; // normalized 10-digit Ghana phone number, e.g. "0241234567"
  reason: string;
  addedBy: string;
  addedAt: string;
}

const CACHE_TTL_MS = 5_000;
let cachedEntries: BlacklistEntry[] | null = null;
let cachedSet: Set<string> | null = null;
let cachedAt = 0;

/**
 * Normalizes Ghana phone numbers into canonical 10-digit 0XXXXXXXXX form
 * so 0241234567, +233241234567, 233241234567, and 024-123-4567 all match.
 */
export function normalizeBlacklistPhone(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("233") && digits.length === 12) {
    return "0" + digits.slice(3);
  }
  if (digits.length === 9 && !digits.startsWith("0")) {
    return "0" + digits;
  }
  if (digits.length === 10 && digits.startsWith("0")) {
    return digits;
  }
  return digits;
}

export function invalidateBlacklistCache(): void {
  cachedEntries = null;
  cachedSet = null;
  cachedAt = 0;
}

export async function getBlacklistEntries(
  options: { bypassCache?: boolean } = {}
): Promise<BlacklistEntry[]> {
  if (!options.bypassCache && cachedEntries && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedEntries;
  }

  const row = await prisma.systemSetting.findUnique({
    where: { key: BLACKLIST_SETTING_KEY },
    select: { value: true },
  });

  let entries: BlacklistEntry[] = [];
  if (row?.value) {
    try {
      const parsed = JSON.parse(row.value);
      if (Array.isArray(parsed)) {
        entries = parsed
          .filter((item) => item && typeof item.number === "string")
          .map((item) => ({
            number: normalizeBlacklistPhone(item.number),
            reason: String(item.reason || "").trim(),
            addedBy: String(item.addedBy || "Admin"),
            addedAt: String(item.addedAt || new Date().toISOString()),
          }))
          .filter((item) => item.number.length >= 9);
      }
    } catch {
      entries = [];
    }
  }

  cachedEntries = entries;
  cachedSet = new Set(entries.map((e) => e.number));
  cachedAt = Date.now();
  return entries;
}

export async function getBlacklistedNumbersSet(): Promise<Set<string>> {
  if (cachedSet && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedSet;
  }
  const entries = await getBlacklistEntries();
  return cachedSet ?? new Set(entries.map((e) => e.number));
}

export async function isPhoneBlacklisted(
  rawPhone: string
): Promise<{ blocked: boolean; number: string; reason?: string }> {
  const norm = normalizeBlacklistPhone(rawPhone);
  if (!norm) return { blocked: false, number: "" };
  const set = await getBlacklistedNumbersSet();
  if (!set.has(norm)) return { blocked: false, number: norm };
  const entries = await getBlacklistEntries();
  const match = entries.find((e) => e.number === norm);
  return { blocked: true, number: norm, reason: match?.reason || undefined };
}

export async function findBlacklistedNumbers(rawPhones: string[]): Promise<string[]> {
  if (!Array.isArray(rawPhones) || rawPhones.length === 0) return [];
  const set = await getBlacklistedNumbersSet();
  if (set.size === 0) return [];
  const found = new Set<string>();
  for (const raw of rawPhones) {
    const norm = normalizeBlacklistPhone(raw);
    if (norm && set.has(norm)) {
      found.add(norm);
    }
  }
  return Array.from(found);
}

export async function addBlacklistNumbers(
  rawInput: string | string[],
  reason: string,
  addedBy: string
): Promise<{ added: number; duplicates: number; invalid: number; total: number }> {
  const tokens = Array.isArray(rawInput)
    ? rawInput
    : String(rawInput || "")
        .split(/[\n,;|\t\s]+/)
        .map((t) => t.trim())
        .filter(Boolean);

  const existing = await getBlacklistEntries({ bypassCache: true });
  const existingMap = new Map(existing.map((e) => [e.number, e]));
  const cleanReason = String(reason || "").trim().slice(0, 200);
  const now = new Date().toISOString();

  let added = 0;
  let duplicates = 0;
  let invalid = 0;

  for (const tok of tokens) {
    const norm = normalizeBlacklistPhone(tok);
    if (!/^0\d{9}$/.test(norm)) {
      invalid++;
      continue;
    }
    if (existingMap.has(norm)) {
      duplicates++;
      continue;
    }
    const entry: BlacklistEntry = {
      number: norm,
      reason: cleanReason,
      addedBy,
      addedAt: now,
    };
    existingMap.set(norm, entry);
    added++;
  }

  const next = Array.from(existingMap.values()).sort((a, b) =>
    b.addedAt.localeCompare(a.addedAt)
  );

  await prisma.systemSetting.upsert({
    where: { key: BLACKLIST_SETTING_KEY },
    create: { key: BLACKLIST_SETTING_KEY, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  });

  invalidateBlacklistCache();
  return { added, duplicates, invalid, total: next.length };
}

export async function removeBlacklistNumbers(
  rawNumbers: string[]
): Promise<{ removed: number; total: number }> {
  const toRemove = new Set(rawNumbers.map((n) => normalizeBlacklistPhone(n)).filter(Boolean));
  const existing = await getBlacklistEntries({ bypassCache: true });
  const next = existing.filter((e) => !toRemove.has(e.number));
  const removed = existing.length - next.length;

  await prisma.systemSetting.upsert({
    where: { key: BLACKLIST_SETTING_KEY },
    create: { key: BLACKLIST_SETTING_KEY, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  });

  invalidateBlacklistCache();
  return { removed, total: next.length };
}

// ---------------------------------------------------------------------------
// Per-Storefront Blacklist (zero schema migration via SystemSetting)
// ---------------------------------------------------------------------------

export function storefrontBlacklistKey(storefrontId: string): string {
  return `storefront_blacklist:${storefrontId}`;
}

export async function getStorefrontBlacklistEntries(
  storefrontId: string
): Promise<BlacklistEntry[]> {
  if (!storefrontId) return [];
  const row = await prisma.systemSetting.findUnique({
    where: { key: storefrontBlacklistKey(storefrontId) },
    select: { value: true },
  });
  if (!row?.value) return [];
  try {
    const parsed = JSON.parse(row.value);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.number === "string")
      .map((item) => ({
        number: normalizeBlacklistPhone(item.number),
        reason: String(item.reason || "").trim(),
        addedBy: String(item.addedBy || "Store Owner"),
        addedAt: String(item.addedAt || new Date().toISOString()),
      }))
      .filter((item) => item.number.length >= 9);
  } catch {
    return [];
  }
}

export async function addStorefrontBlacklistNumbers(
  storefrontId: string,
  rawInput: string | string[],
  reason: string,
  addedBy: string
): Promise<{ added: number; duplicates: number; invalid: number; total: number }> {
  const tokens = Array.isArray(rawInput)
    ? rawInput
    : String(rawInput || "")
        .split(/[\n,;|\t\s]+/)
        .map((t) => t.trim())
        .filter(Boolean);

  const existing = await getStorefrontBlacklistEntries(storefrontId);
  const existingMap = new Map(existing.map((e) => [e.number, e]));
  const cleanReason = String(reason || "").trim().slice(0, 200);
  const now = new Date().toISOString();

  let added = 0;
  let duplicates = 0;
  let invalid = 0;

  for (const tok of tokens) {
    const norm = normalizeBlacklistPhone(tok);
    if (!/^0\d{9}$/.test(norm)) {
      invalid++;
      continue;
    }
    if (existingMap.has(norm)) {
      duplicates++;
      continue;
    }
    existingMap.set(norm, {
      number: norm,
      reason: cleanReason,
      addedBy,
      addedAt: now,
    });
    added++;
  }

  const next = Array.from(existingMap.values()).sort((a, b) =>
    b.addedAt.localeCompare(a.addedAt)
  );

  const key = storefrontBlacklistKey(storefrontId);
  await prisma.systemSetting.upsert({
    where: { key },
    create: { key, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  });

  return { added, duplicates, invalid, total: next.length };
}

export async function removeStorefrontBlacklistNumbers(
  storefrontId: string,
  rawNumbers: string[]
): Promise<{ removed: number; total: number }> {
  const toRemove = new Set(
    rawNumbers.map((n) => normalizeBlacklistPhone(n)).filter(Boolean)
  );
  const existing = await getStorefrontBlacklistEntries(storefrontId);
  const next = existing.filter((e) => !toRemove.has(e.number));
  const removed = existing.length - next.length;

  const key = storefrontBlacklistKey(storefrontId);
  await prisma.systemSetting.upsert({
    where: { key },
    create: { key, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  });

  return { removed, total: next.length };
}

export interface StorefrontBlacklistEntryWithStore extends BlacklistEntry {
  storefrontId: string;
}

/**
 * Returns every storefront-specific blacklist entry across all storefronts,
 * sorted newest first, plus a per-storefront count map.
 */
export async function getAllStorefrontBlacklistEntries(): Promise<{
  entries: StorefrontBlacklistEntryWithStore[];
  countsByStorefront: Record<string, number>;
}> {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { startsWith: "storefront_blacklist:" } },
    select: { key: true, value: true },
  });

  const entries: StorefrontBlacklistEntryWithStore[] = [];
  const countsByStorefront: Record<string, number> = {};

  for (const row of rows) {
    const storefrontId = row.key.slice("storefront_blacklist:".length);
    if (!storefrontId || !row.value) continue;
    try {
      const parsed = JSON.parse(row.value);
      if (!Array.isArray(parsed)) continue;
      let count = 0;
      for (const item of parsed) {
        if (!item || typeof item.number !== "string") continue;
        const number = normalizeBlacklistPhone(item.number);
        if (number.length < 9) continue;
        count++;
        entries.push({
          storefrontId,
          number,
          reason: String(item.reason || "").trim(),
          addedBy: String(item.addedBy || "Store Owner"),
          addedAt: String(item.addedAt || new Date().toISOString()),
        });
      }
      if (count > 0) {
        countsByStorefront[storefrontId] = count;
      }
    } catch {
      continue;
    }
  }

  entries.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  return { entries, countsByStorefront };
}

/**
 * Checks whether a phone number is blocked on a specific storefront.
 * Checks GLOBAL blacklist first, then that specific storefront's blacklist.
 */
export async function isPhoneBlacklistedForStorefront(
  storefrontId: string,
  rawPhone: string
): Promise<{ blocked: boolean; scope?: "global" | "storefront"; number: string; reason?: string }> {
  const norm = normalizeBlacklistPhone(rawPhone);
  if (!norm) return { blocked: false, number: "" };

  // 1. Global blacklist blocks everywhere
  const globalCheck = await isPhoneBlacklisted(norm);
  if (globalCheck.blocked) {
    return {
      blocked: true,
      scope: "global",
      number: norm,
      reason: globalCheck.reason,
    };
  }

  // 2. Storefront-specific blacklist blocks ONLY on this storefront
  if (storefrontId) {
    const sfEntries = await getStorefrontBlacklistEntries(storefrontId);
    const match = sfEntries.find((e) => e.number === norm);
    if (match) {
      return {
        blocked: true,
        scope: "storefront",
        number: norm,
        reason: match.reason || undefined,
      };
    }
  }

  return { blocked: false, number: norm };
}
