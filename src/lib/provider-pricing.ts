import { prisma } from "@/lib/prisma";
import { getProviderRoutingConfig } from "@/lib/provider-apis/router";
import { TopUpGhClient } from "@/lib/provider-apis/topupgh";
import { TskconnectClient } from "@/lib/provider-apis/tskconnect";
import { BigwindataClient } from "@/lib/provider-apis/bigwindata";

export type AutoPricedProvider = "TOPUPGH" | "TSKCONNECT" | "BIGWINDATA";
export type ManualPricedProvider = "BIGWIN_TELECEL" | "GHCONNECT";

export interface CachedPriceEntry {
  network: string; // normalized: MTN | TELECEL | AIRTELTIGO | AIRTELTIGO_BIGTIME | MTN_XPRESS
  gb: number;
  price: number;
  label?: string;
  available?: boolean;
}

export interface ProviderPriceCache {
  provider: AutoPricedProvider;
  updatedAt: string;
  items: CachedPriceEntry[];
  error?: string;
}

export interface ProviderPricingStore {
  caches: Record<AutoPricedProvider, ProviderPriceCache | null>;
  manual: Record<ManualPricedProvider, Record<string, number>>; // key: "NETWORK:GB" or "GB"
  packageCosts: Record<string, number>; // key: packageId
  networkRoutes?: Record<string, string>;
  defaultProvider?: string;
  routingEnabled?: boolean;
}

export const AUTO_PROVIDERS: AutoPricedProvider[] = [
  "TOPUPGH",
  "TSKCONNECT",
  "BIGWINDATA",
];

export const MANUAL_PROVIDERS: ManualPricedProvider[] = [
  "BIGWIN_TELECEL",
  "GHCONNECT",
];

const CACHE_KEY = (p: AutoPricedProvider) => `provider_cost_cache:${p}`;
const MANUAL_KEY = (p: ManualPricedProvider) => `provider_cost_manual:${p}`;
export const PACKAGE_COSTS_KEY = "package_cost_prices";

export function normalizePricingNetwork(net?: string | null): string {
  const s = (net || "").trim().toUpperCase();
  if (!s) return "MTN";
  if (s.includes("XPRESS")) return "MTN_XPRESS";
  if (s.startsWith("MTN")) return "MTN";
  if (s.startsWith("TELECEL") || s.includes("VODAFONE")) return "TELECEL";
  if (s.includes("BIGTIME") || s.includes("BIG_TIME")) return "AIRTELTIGO_BIGTIME";
  if (s.startsWith("AIRTELTIGO") || s.startsWith("AT")) return "AIRTELTIGO";
  return s;
}

export function normalizePricingProvider(provider?: string | null): string {
  const s = (provider || "").trim().toUpperCase();
  if (!s) return "MANUAL";
  if (s.includes("TOPUPGH") || s === "TOPUP") return "TOPUPGH";
  if (s.includes("TSK")) return "TSKCONNECT";
  if (s.includes("BIGWIN_TELECEL") || s.includes("BIGWINPORTAL") || s.includes("BWTELECEL")) {
    return "BIGWIN_TELECEL";
  }
  if (s.includes("BIGWIN")) return "BIGWINDATA";
  if (s.includes("GHCONNECT") || s.includes("GHDATACONNECT")) return "GHCONNECT";
  return s;
}

function parseGb(val: unknown): number {
  if (typeof val === "number") return val;
  const s = String(val ?? "").trim().replace(/gb$/i, "").trim();
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
}

function parsePrice(val: unknown): number {
  if (typeof val === "number") return val;
  const s = String(val ?? "").replace(/[^0-9.-]/g, "");
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
}

function gbKey(gb: number): string {
  const n = Number(gb);
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

function parseJsonSafe<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function loadProviderPricingStore(opts?: {
  autoSyncStale?: boolean;
}): Promise<ProviderPricingStore> {
  const keys = [
    ...AUTO_PROVIDERS.map(CACHE_KEY),
    ...MANUAL_PROVIDERS.map(MANUAL_KEY),
    PACKAGE_COSTS_KEY,
  ];
  const [rows, routingConfig] = await Promise.all([
    prisma.systemSetting.findMany({
      where: { key: { in: keys } },
      select: { key: true, value: true },
    }),
    getProviderRoutingConfig().catch(() => null),
  ]);
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const caches: Record<AutoPricedProvider, ProviderPriceCache | null> = {
    TOPUPGH: parseJsonSafe<ProviderPriceCache | null>(map.get(CACHE_KEY("TOPUPGH")), null),
    TSKCONNECT: parseJsonSafe<ProviderPriceCache | null>(map.get(CACHE_KEY("TSKCONNECT")), null),
    BIGWINDATA: parseJsonSafe<ProviderPriceCache | null>(map.get(CACHE_KEY("BIGWINDATA")), null),
  };

  const manual: Record<ManualPricedProvider, Record<string, number>> = {
    BIGWIN_TELECEL: parseJsonSafe<Record<string, number>>(map.get(MANUAL_KEY("BIGWIN_TELECEL")), {}),
    GHCONNECT: parseJsonSafe<Record<string, number>>(map.get(MANUAL_KEY("GHCONNECT")), {}),
  };

  const packageCosts = parseJsonSafe<Record<string, number>>(map.get(PACKAGE_COSTS_KEY), {});

  // Lazy auto-sync: if an enabled auto-priced provider has no cache yet (or >6h old),
  // fetch it automatically so the Profit page works without manual syncing.
  if (opts?.autoSyncStale && routingConfig) {
    const staleMs = 6 * 60 * 60 * 1000;
    const now = Date.now();
    const toSync: AutoPricedProvider[] = [];
    const activeFlags: Record<AutoPricedProvider, boolean> = {
      TOPUPGH:
        routingConfig.topupgh.enabled &&
        Boolean(routingConfig.topupgh.apiKey && routingConfig.topupgh.apiSecret),
      TSKCONNECT:
        routingConfig.tskconnect.enabled && Boolean(routingConfig.tskconnect.apiKey),
      BIGWINDATA:
        routingConfig.bigwindata.enabled && Boolean(routingConfig.bigwindata.apiKey),
    };
    for (const p of AUTO_PROVIDERS) {
      if (!activeFlags[p]) continue;
      const cache = caches[p];
      const ageMs = cache?.updatedAt ? now - Date.parse(cache.updatedAt) : Infinity;
      if (!cache || !Array.isArray(cache.items) || cache.items.length === 0 || ageMs > staleMs) {
        toSync.push(p);
      }
    }
    if (toSync.length > 0) {
      await Promise.allSettled(toSync.map((p) => syncAutoProviderPrices(p)));
      const refreshed = await prisma.systemSetting.findMany({
        where: { key: { in: toSync.map(CACHE_KEY) } },
        select: { key: true, value: true },
      });
      for (const r of refreshed) {
        for (const p of toSync) {
          if (r.key === CACHE_KEY(p)) {
            caches[p] = parseJsonSafe<ProviderPriceCache | null>(r.value, caches[p]);
          }
        }
      }
    }
  }

  return {
    caches,
    manual,
    packageCosts,
    networkRoutes: routingConfig?.networkRoutes ?? {},
    defaultProvider: routingConfig?.defaultProvider,
    routingEnabled: routingConfig?.enabled ?? false,
  };
}

export async function saveManualProviderPrices(
  provider: ManualPricedProvider,
  prices: Record<string, number>
): Promise<Record<string, number>> {
  const cleaned: Record<string, number> = {};
  for (const [k, v] of Object.entries(prices || {})) {
    const num = Number(v);
    if (k.trim() && Number.isFinite(num) && num >= 0) {
      cleaned[k.trim().toUpperCase()] = Math.round(num * 100) / 100;
    }
  }
  await prisma.systemSetting.upsert({
    where: { key: MANUAL_KEY(provider) },
    update: { value: JSON.stringify(cleaned) },
    create: { key: MANUAL_KEY(provider), value: JSON.stringify(cleaned) },
  });
  return cleaned;
}

export async function savePackageCostPrice(
  packageId: string,
  costPriceGHS: number | null
): Promise<Record<string, number>> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: PACKAGE_COSTS_KEY },
    select: { value: true },
  });
  const current = parseJsonSafe<Record<string, number>>(row?.value, {});
  if (costPriceGHS === null || !Number.isFinite(costPriceGHS) || costPriceGHS < 0) {
    delete current[packageId];
  } else {
    current[packageId] = Math.round(costPriceGHS * 100) / 100;
  }
  await prisma.systemSetting.upsert({
    where: { key: PACKAGE_COSTS_KEY },
    update: { value: JSON.stringify(current) },
    create: { key: PACKAGE_COSTS_KEY, value: JSON.stringify(current) },
  });
  return current;
}

export async function savePackageCostPricesBulk(
  costs: Record<string, number | null>
): Promise<Record<string, number>> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: PACKAGE_COSTS_KEY },
    select: { value: true },
  });
  const current = parseJsonSafe<Record<string, number>>(row?.value, {});
  for (const [pkgId, val] of Object.entries(costs || {})) {
    if (!pkgId) continue;
    if (val === null || val === undefined || !Number.isFinite(Number(val)) || Number(val) < 0) {
      delete current[pkgId];
    } else {
      current[pkgId] = Math.round(Number(val) * 100) / 100;
    }
  }
  await prisma.systemSetting.upsert({
    where: { key: PACKAGE_COSTS_KEY },
    update: { value: JSON.stringify(current) },
    create: { key: PACKAGE_COSTS_KEY, value: JSON.stringify(current) },
  });
  return current;
}

function normalizeGbValue(rawGb: number): number {
  if (!Number.isFinite(rawGb) || rawGb <= 0) return rawGb;
  // TopUpGH returns data_size in MB (e.g. 1024 = 1GB, 25600 = 25GB).
  if (rawGb >= 500 && rawGb % 1024 === 0) return rawGb / 1024;
  if (rawGb >= 500 && rawGb % 1000 === 0) return rawGb / 1000;
  if (rawGb >= 512) return Math.round((rawGb / 1024) * 100) / 100;
  return Math.round(rawGb * 100) / 100;
}

function findInCache(
  cache: ProviderPriceCache | null,
  network: string,
  gb: number
): number | null {
  if (!cache || !Array.isArray(cache.items) || cache.items.length === 0) return null;
  const normNet = normalizePricingNetwork(network);

  let match = cache.items.find(
    (item) => item.network === normNet && Math.abs(normalizeGbValue(item.gb) - gb) < 0.01
  );

  // Friendly cross-network fallbacks for sub-types
  if (!match && normNet === "MTN_XPRESS") {
    match = cache.items.find(
      (item) => item.network === "MTN" && Math.abs(normalizeGbValue(item.gb) - gb) < 0.01
    );
  }
  if (!match && (normNet === "AIRTELTIGO_BIGTIME" || normNet === "AIRTELTIGO")) {
    const alt = normNet === "AIRTELTIGO_BIGTIME" ? "AIRTELTIGO" : "AIRTELTIGO_BIGTIME";
    match = cache.items.find(
      (item) => item.network === alt && Math.abs(normalizeGbValue(item.gb) - gb) < 0.01
    );
  }

  return match && Number.isFinite(match.price) && match.price >= 0 ? match.price : null;
}

function findInManual(
  manual: Record<string, number>,
  network: string,
  gb: number
): number | null {
  if (!manual) return null;
  const normNet = normalizePricingNetwork(network);
  const g = gbKey(gb);
  const candidates = [`${normNet}:${g}`, g];
  if (normNet === "MTN_XPRESS") candidates.push(`MTN:${g}`);
  if (normNet === "AIRTELTIGO_BIGTIME") candidates.push(`AIRTELTIGO:${g}`);
  if (normNet === "AIRTELTIGO") candidates.push(`AIRTELTIGO_BIGTIME:${g}`);

  for (const key of candidates) {
    const v = manual[key];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
      return v;
    }
  }
  return null;
}

export interface ResolvedCostPrice {
  costPrice: number | null;
  effectiveProvider: string;
  source:
    | "TOPUPGH_API"
    | "TSKCONNECT_API"
    | "BIGWINDATA_API"
    | "BIGWIN_TELECEL_MANUAL"
    | "GHCONNECT_MANUAL"
    | "PACKAGE_MANUAL"
    | "UNPRICED";
  sourceLabel: string;
}

export function resolveEffectiveProviderForOrder(
  order: { provider?: string | null; network: string },
  store: ProviderPricingStore
): string {
  const explicit = normalizePricingProvider(order.provider);
  if (explicit && explicit !== "MANUAL") {
    return explicit;
  }

  // Fallback to the currently active routed provider for this network
  if (store.routingEnabled !== false && store.networkRoutes) {
    const rawNet = (order.network || "").trim().toUpperCase();
    const normNet = normalizePricingNetwork(rawNet);
    const candidates = [rawNet, normNet];
    if (normNet === "AIRTELTIGO") candidates.push("AIRTELTIGO_ISHARE");
    if (rawNet === "AIRTELTIGO_ISHARE") candidates.push("AIRTELTIGO");

    for (const key of candidates) {
      const routed = store.networkRoutes[key];
      if (routed) {
        // Respect explicit network route even when set to MANUAL — never fall through to defaultProvider
        return normalizePricingProvider(routed);
      }
    }
    if (store.defaultProvider && store.defaultProvider !== "MANUAL") {
      return normalizePricingProvider(store.defaultProvider);
    }
  }

  return "MANUAL";
}

/**
 * Resolves the unit cost price (GHS) for an order according to configured rules:
 * - Uses order.provider if set; otherwise uses the active routed provider for that network
 * - TOPUPGH / TSKCONNECT / BIGWINDATA: auto-fetched API cache -> fallback to package manual cost
 * - BIGWIN_TELECEL / GHCONNECT: manual per-provider cost table -> fallback to package manual cost
 * - MANUAL / other: package manual cost
 */
export function resolveOrderCostPrice(
  order: {
    provider?: string | null;
    network: string;
    gbAmount: number;
    packageId?: string | null;
  },
  store: ProviderPricingStore,
  packageKeyFallback?: Map<string, number>
): ResolvedCostPrice {
  const provider = resolveEffectiveProviderForOrder(order, store);

  if (provider === "TOPUPGH" || provider === "TSKCONNECT" || provider === "BIGWINDATA") {
    const cached = findInCache(store.caches[provider], order.network, order.gbAmount);
    if (cached !== null) {
      return {
        costPrice: cached,
        effectiveProvider: provider,
        source: `${provider}_API` as ResolvedCostPrice["source"],
        sourceLabel: `${provider} API`,
      };
    }
  } else if (provider === "BIGWIN_TELECEL" || provider === "GHCONNECT") {
    const manualVal = findInManual(store.manual[provider], order.network, order.gbAmount);
    if (manualVal !== null) {
      return {
        costPrice: manualVal,
        effectiveProvider: provider,
        source: `${provider}_MANUAL` as ResolvedCostPrice["source"],
        sourceLabel:
          provider === "BIGWIN_TELECEL" ? "BigWin Portal (Manual)" : "GHConnect (Manual)",
      };
    }
  }

  // Fallback to manual package cost price (by packageId or network:gb lookup)
  if (order.packageId && typeof store.packageCosts[order.packageId] === "number") {
    return {
      costPrice: store.packageCosts[order.packageId],
      effectiveProvider: provider,
      source: "PACKAGE_MANUAL",
      sourceLabel: "Package Cost (Manual)",
    };
  }
  if (packageKeyFallback) {
    const normNet = normalizePricingNetwork(order.network);
    const fb = packageKeyFallback.get(`${normNet}:${gbKey(order.gbAmount)}`);
    if (typeof fb === "number" && Number.isFinite(fb)) {
      return {
        costPrice: fb,
        effectiveProvider: provider,
        source: "PACKAGE_MANUAL",
        sourceLabel: "Package Cost (Manual)",
      };
    }
  }

  return {
    costPrice: null,
    effectiveProvider: provider,
    source: "UNPRICED",
    sourceLabel: "Unpriced",
  };
}

export async function syncAutoProviderPrices(
  target: AutoPricedProvider | "ALL" = "ALL"
): Promise<{
  results: Record<
    string,
    { ok: boolean; count: number; updatedAt?: string; error?: string }
  >;
}> {
  const config = await getProviderRoutingConfig();
  const providersToSync: AutoPricedProvider[] =
    target === "ALL" ? AUTO_PROVIDERS : [target];
  const results: Record<
    string,
    { ok: boolean; count: number; updatedAt?: string; error?: string }
  > = {};

  await Promise.all(
    providersToSync.map(async (provider) => {
      const updatedAt = new Date().toISOString();
      try {
        let items: CachedPriceEntry[] = [];

        if (provider === "TOPUPGH") {
          const client = new TopUpGhClient(config.topupgh);
          if (!client.isConfigured) {
            throw new Error("TopUpGH API credentials not configured");
          }
          const res = await client.getProducts();
          items = (res.products || [])
            .map((p) => ({
              network: normalizePricingNetwork(p.network),
              gb: normalizeGbValue(parseGb(p.data_size)),
              price: Math.round(parsePrice(p.price) * 100) / 100,
              label: p.name,
              available: p.in_stock,
            }))
            .filter((x) => Number.isFinite(x.gb) && x.gb > 0 && Number.isFinite(x.price) && x.price >= 0);
        } else if (provider === "TSKCONNECT") {
          const client = new TskconnectClient(config.tskconnect);
          if (!client.isConfigured) {
            throw new Error("Tskconnect API key not configured");
          }
          const res = await client.getPackages();
          items = (res.data || [])
            .map((p) => ({
              network: normalizePricingNetwork(p.network),
              gb: parseGb(p.dataGb),
              price: Math.round(parsePrice(p.price) * 100) / 100,
              label: p.name,
              available: p.available,
            }))
            .filter((x) => Number.isFinite(x.gb) && x.gb > 0 && Number.isFinite(x.price) && x.price >= 0);
        } else if (provider === "BIGWINDATA") {
          const client = new BigwindataClient(config.bigwindata);
          const bundles = await client.getBundles(undefined, true);
          items = (bundles || [])
            .map((b) => ({
              network: normalizePricingNetwork(b.network_code),
              gb: parseGb(b.capacity_gb),
              price: Math.round(parsePrice(b.price) * 100) / 100,
              label: b.label,
              available: b.available,
            }))
            .filter((x) => Number.isFinite(x.gb) && x.gb > 0 && Number.isFinite(x.price) && x.price >= 0);
        }

        const payload: ProviderPriceCache = { provider, updatedAt, items };
        await prisma.systemSetting.upsert({
          where: { key: CACHE_KEY(provider) },
          update: { value: JSON.stringify(payload) },
          create: { key: CACHE_KEY(provider), value: JSON.stringify(payload) },
        });
        results[provider] = { ok: true, count: items.length, updatedAt };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Sync failed";
        results[provider] = { ok: false, count: 0, error: msg };
      }
    })
  );

  return { results };
}
