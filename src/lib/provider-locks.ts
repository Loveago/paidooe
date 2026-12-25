export const STALE_LOCK_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes

export function isProviderLockRef(ref: string | null | undefined): boolean {
  if (!ref) return false;
  return ref.startsWith("TOPUPGH_LOCK:") || ref.startsWith("TSKCONNECT_LOCK:");
}

export function getProviderLockTimestampMs(
  providerReference: string | null | undefined,
  fallbackDate?: string | Date | null
): number | null {
  if (!isProviderLockRef(providerReference)) return null;
  const match = providerReference!.match(/^(?:TOPUPGH_LOCK|TSKCONNECT_LOCK):(\d+)/);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (fallbackDate) {
    const ms = new Date(fallbackDate).getTime();
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

export function isStaleProviderLock(
  order: {
    status?: string | null;
    providerReference?: string | null;
    updatedAt?: string | Date | null;
  },
  thresholdMs: number = STALE_LOCK_THRESHOLD_MS
): boolean {
  if ((order.status || "").toUpperCase() !== "PENDING") return false;
  if (!isProviderLockRef(order.providerReference)) return false;
  const lockMs = getProviderLockTimestampMs(order.providerReference, order.updatedAt);
  if (lockMs === null) return false;
  return Date.now() - lockMs >= thresholdMs;
}

export function getProviderLockAgeMinutes(
  order: {
    providerReference?: string | null;
    updatedAt?: string | Date | null;
  }
): number {
  const lockMs = getProviderLockTimestampMs(order.providerReference, order.updatedAt);
  if (lockMs === null) return 0;
  return Math.max(0, Math.floor((Date.now() - lockMs) / 60_000));
}
