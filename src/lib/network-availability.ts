import { prisma } from "@/lib/prisma";

export const ENABLED_NETWORKS_KEY = "enabled_networks_map";

export const CONTROLLED_NETWORKS = [
  { key: "MTN", label: "MTN" },
  { key: "TELECEL", label: "Telecel" },
  { key: "AIRTELTIGO", label: "AT iShare" },
  { key: "AIRTELTIGO_BIGTIME", label: "AT Big Time" },
] as const;

export type NetworkAvailabilityMap = Record<string, boolean>;

export function normalizeNetworkKey(network: string): string {
  const upper = (network || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (upper === "AT_ISHARE" || upper === "AIRTELTIGO_ISHARE" || upper === "AT") {
    return "AIRTELTIGO";
  }
  if (upper === "AT_BIGTIME" || upper === "AIRTELTIGO_BIG_TIME" || upper === "AT_BIG_TIME") {
    return "AIRTELTIGO_BIGTIME";
  }
  return upper;
}

export async function getNetworkAvailabilityMap(): Promise<NetworkAvailabilityMap> {
  const defaults: NetworkAvailabilityMap = {
    MTN: true,
    TELECEL: true,
    AIRTELTIGO: true,
    AIRTELTIGO_BIGTIME: true,
  };

  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: ENABLED_NETWORKS_KEY },
      select: { value: true },
    });
    if (!row?.value) return defaults;
    const parsed = JSON.parse(row.value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const merged: NetworkAvailabilityMap = { ...defaults };
      for (const [k, v] of Object.entries(parsed)) {
        merged[normalizeNetworkKey(k)] = v !== false;
      }
      return merged;
    }
  } catch {
    // Fallback to all enabled if setting is malformed
  }
  return defaults;
}

export async function isNetworkEnabled(
  network: string,
  preloaded?: NetworkAvailabilityMap
): Promise<boolean> {
  const map = preloaded ?? (await getNetworkAvailabilityMap());
  const key = normalizeNetworkKey(network);
  return map[key] !== false;
}

export async function setNetworkEnabled(
  network: string,
  enabled: boolean
): Promise<NetworkAvailabilityMap> {
  const current = await getNetworkAvailabilityMap();
  const key = normalizeNetworkKey(network);
  const next: NetworkAvailabilityMap = { ...current, [key]: Boolean(enabled) };
  await prisma.systemSetting.upsert({
    where: { key: ENABLED_NETWORKS_KEY },
    update: { value: JSON.stringify(next) },
    create: { key: ENABLED_NETWORKS_KEY, value: JSON.stringify(next) },
  });
  return next;
}

export function getNetworkDisplayLabel(network: string): string {
  const key = normalizeNetworkKey(network);
  return CONTROLLED_NETWORKS.find((n) => n.key === key)?.label ?? network;
}
