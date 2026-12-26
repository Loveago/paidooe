import { prisma } from "@/lib/prisma";

export const ENABLED_NETWORKS_KEY = "enabled_networks_map";
export const DISABLED_NETWORK_REASONS_KEY = "disabled_networks_reasons_map";

export const DEFAULT_NETWORK_OFF_REASONS = [
  "Network down",
  "Maintenance in progress",
  "Temporarily out of stock",
  "High delay — paused temporarily",
  "Provider API issue",
] as const;

export const CONTROLLED_NETWORKS = [
  { key: "MTN", label: "MTN" },
  { key: "TELECEL", label: "Telecel" },
  { key: "AIRTELTIGO", label: "AT iShare" },
  { key: "AIRTELTIGO_BIGTIME", label: "AT Big Time" },
] as const;

export type NetworkAvailabilityMap = Record<string, boolean>;
export type NetworkReasonsMap = Record<string, string>;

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

export async function getNetworkReasonsMap(): Promise<NetworkReasonsMap> {
  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: DISABLED_NETWORK_REASONS_KEY },
      select: { value: true },
    });
    if (!row?.value) return {};
    const parsed = JSON.parse(row.value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const out: NetworkReasonsMap = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "string" && v.trim()) {
          out[normalizeNetworkKey(k)] = v.trim();
        }
      }
      return out;
    }
  } catch {
    // Fallback to empty map
  }
  return {};
}

export async function getNetworkAvailabilityState(): Promise<{
  networks: NetworkAvailabilityMap;
  reasons: NetworkReasonsMap;
}> {
  const [networks, reasons] = await Promise.all([
    getNetworkAvailabilityMap(),
    getNetworkReasonsMap(),
  ]);
  return { networks, reasons };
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
  enabled: boolean,
  reason?: string | null
): Promise<{ networks: NetworkAvailabilityMap; reasons: NetworkReasonsMap }> {
  const [currentNetworks, currentReasons] = await Promise.all([
    getNetworkAvailabilityMap(),
    getNetworkReasonsMap(),
  ]);
  const key = normalizeNetworkKey(network);
  const nextNetworks: NetworkAvailabilityMap = { ...currentNetworks, [key]: Boolean(enabled) };
  const nextReasons: NetworkReasonsMap = { ...currentReasons };

  if (enabled) {
    delete nextReasons[key];
  } else {
    const trimmed = (reason ?? "").trim();
    if (trimmed) {
      nextReasons[key] = trimmed;
    } else {
      delete nextReasons[key];
    }
  }

  await prisma.$transaction([
    prisma.systemSetting.upsert({
      where: { key: ENABLED_NETWORKS_KEY },
      update: { value: JSON.stringify(nextNetworks) },
      create: { key: ENABLED_NETWORKS_KEY, value: JSON.stringify(nextNetworks) },
    }),
    prisma.systemSetting.upsert({
      where: { key: DISABLED_NETWORK_REASONS_KEY },
      update: { value: JSON.stringify(nextReasons) },
      create: { key: DISABLED_NETWORK_REASONS_KEY, value: JSON.stringify(nextReasons) },
    }),
  ]);

  return { networks: nextNetworks, reasons: nextReasons };
}

export function getNetworkDisplayLabel(network: string): string {
  const key = normalizeNetworkKey(network);
  return CONTROLLED_NETWORKS.find((n) => n.key === key)?.label ?? network;
}

export function getNetworkUnavailableReason(
  network: string,
  reasons?: NetworkReasonsMap
): string | null {
  const key = normalizeNetworkKey(network);
  const r = reasons?.[key]?.trim();
  return r || null;
}

export function getNetworkUnavailableMessage(
  network: string,
  reasons?: NetworkReasonsMap
): string {
  const label = getNetworkDisplayLabel(network);
  const reason = getNetworkUnavailableReason(network, reasons);
  return reason
    ? `${label} is currently unavailable: ${reason}.`
    : `${label} is currently turned off. Please try again later.`;
}
