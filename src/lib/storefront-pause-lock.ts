import { prisma } from "@/lib/prisma";

export const STOREFRONT_PAUSE_LOCK_KEY = "storefront_pause_locked_ids";

/**
 * Returns the set of storefront IDs whose owners are NOT allowed to pause
 * their storefront on their own (e.g. after an admin unpaused it).
 */
export async function getPauseLockedStorefrontIds(): Promise<Set<string>> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: STOREFRONT_PAUSE_LOCK_KEY },
    select: { value: true },
  });
  if (!row?.value) return new Set();
  try {
    const parsed = JSON.parse(row.value);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === "string" && id.length > 0));
  } catch {
    return new Set();
  }
}

export async function isStorefrontPauseLocked(storefrontId: string): Promise<boolean> {
  const locked = await getPauseLockedStorefrontIds();
  return locked.has(storefrontId);
}

async function saveLockedIds(ids: Set<string>): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: STOREFRONT_PAUSE_LOCK_KEY },
    create: { key: STOREFRONT_PAUSE_LOCK_KEY, value: JSON.stringify(Array.from(ids)) },
    update: { value: JSON.stringify(Array.from(ids)) },
  });
}

export async function lockStorefrontPause(storefrontIds: string[]): Promise<void> {
  if (storefrontIds.length === 0) return;
  const locked = await getPauseLockedStorefrontIds();
  for (const id of storefrontIds) {
    if (id) locked.add(id);
  }
  await saveLockedIds(locked);
}

export async function unlockStorefrontPause(storefrontIds: string[]): Promise<void> {
  if (storefrontIds.length === 0) return;
  const locked = await getPauseLockedStorefrontIds();
  let changed = false;
  for (const id of storefrontIds) {
    if (locked.delete(id)) changed = true;
  }
  if (changed) await saveLockedIds(locked);
}
