export const SHOW_ALL_PAGE_SIZE = 100000;

export const PAGE_SIZE_OPTIONS = [
  10,
  20,
  25,
  30,
  40,
  50,
  70,
  80,
  100,
  150,
  200,
  250,
  300,
  350,
  400,
  450,
  500,
  700,
  800,
  1000,
  SHOW_ALL_PAGE_SIZE,
] as const;

export function formatPageSizeLabel(size: number): string {
  return size >= SHOW_ALL_PAGE_SIZE ? "Show all" : String(size);
}

/**
 * Safely parses a requested pageSize query parameter on the server.
 * Allows "all" or large values up to SHOW_ALL_PAGE_SIZE.
 */
export function parsePageSize(
  raw: string | null | undefined,
  defaultSize = 20,
  maxSize = SHOW_ALL_PAGE_SIZE
): number {
  if (!raw) return defaultSize;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "all" || trimmed === "show all") return maxSize;
  const parsed = parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return defaultSize;
  return Math.min(maxSize, parsed);
}
