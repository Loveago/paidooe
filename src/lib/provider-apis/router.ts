import crypto from "crypto";
import { prisma } from "../prisma";
import { changeOrderStatus, isOrderAdminLocked, isProviderFailedHeld } from "../orders";
import { sanitizeCustomerFacingText } from "../types";
import { normalizeGhanaPhoneNumber } from "@/lib/phone-utils";
import { recordOrderApiLog } from "../order-api-logs";
import {
  TopUpGhClient,
  DEFAULT_TOPUPGH_BASE_URL,
  normalizeTopUpGhNetwork,
  mapTopUpGhStatus,
  isTopUpGhDefiniteRejection,
} from "./topupgh";
import {
  TskconnectClient,
  DEFAULT_TSKCONNECT_BASE_URL,
  normalizeTskconnectNetwork,
  resolveTskconnectPackageId,
  generateTskconnectReference,
  mapTskconnectStatus,
} from "./tskconnect";
import { GhconnectClient, DEFAULT_GHCONNECT_BASE_URL } from "./ghconnect";
import { BigwindataClient, DEFAULT_BIGWINDATA_BASE_URL } from "./bigwindata";
import { BigwinTelecelClient, DEFAULT_BIGWIN_TELECEL_BASE_URL } from "./bigwin-telecel";
import type {
  ProviderRoutingConfig,
  ProviderType,
  ProviderDispatchResult,
  TopUpGhConfig,
  TskconnectConfig,
  GhconnectConfig,
  BigwindataConfig,
  BigwinTelecelConfig,
} from "./types";

/**
 * Helper to get an instantiated TopUpGH client with current settings
 */
export async function getTopUpGhClient(): Promise<TopUpGhClient> {
  const config = await getProviderRoutingConfig();
  return new TopUpGhClient(config.topupgh);
}

/**
 * Helper to get an instantiated Tskconnect client with current settings
 */
export async function getTskconnectClient(): Promise<TskconnectClient> {
  const config = await getProviderRoutingConfig();
  return new TskconnectClient(config.tskconnect);
}

/**
 * Standard Ghanaian network keys supported in routing
 */
export const SUPPORTED_ROUTING_NETWORKS = [
  "MTN",
  "MTN_XPRESS",
  "TELECEL",
  "AIRTELTIGO_ISHARE",
  "AIRTELTIGO_BIGTIME",
] as const;

/**
 * Reads provider routing configuration from system settings
 */
export async function getProviderRoutingConfig(): Promise<ProviderRoutingConfig> {
  const settings = await prisma.systemSetting.findMany();
  const map = new Map<string, string>();
  for (const s of settings) map.set(s.key, s.value);

  const getVal = (key: string, fallback = "") => map.get(key) ?? fallback;

  const normalizeProvider = (rawVal: string): ProviderType => {
    const v = rawVal.toUpperCase();
    if (v === "MANUAL") return "MANUAL";
    if (v === "TOPUPGH") return "TOPUPGH";
    if (v === "GHCONNECT") return "GHCONNECT";
    if (v === "BIGWINDATA") return "BIGWINDATA";
    if (v === "BIGWIN_TELECEL") return "BIGWIN_TELECEL";
    return "TSKCONNECT";
  };

  const networkRoutes: Record<string, ProviderType> = {};
  for (const net of SUPPORTED_ROUTING_NETWORKS) {
    const rawVal = getVal(`provider_route_${net}`, "TSKCONNECT");
    networkRoutes[net] = normalizeProvider(rawVal);
  }

  // Also include any dynamically saved routes for custom categories
  for (const [key, val] of map.entries()) {
    if (key.startsWith("provider_route_")) {
      const net = key.replace("provider_route_", "").toUpperCase();
      if (!networkRoutes[net]) {
        networkRoutes[net] = normalizeProvider(val);
      }
    }
  }

  const rawDefault = getVal("provider_routing_default", "TSKCONNECT");
  const defaultProvider = normalizeProvider(rawDefault);

  return {
    enabled: getVal("provider_routing_enabled", "true") === "true",
    defaultProvider,
    autoDispatch: getVal("provider_routing_auto_dispatch", "true") === "true",
    networkRoutes,
    topupgh: {
      enabled: getVal("topupgh_enabled", "false") === "true",
      apiKey: getVal("topupgh_api_key", process.env.TOPUPGH_API_KEY || ""),
      apiSecret: getVal("topupgh_api_secret", process.env.TOPUPGH_API_SECRET || ""),
      baseUrl: getVal("topupgh_base_url", DEFAULT_TOPUPGH_BASE_URL),
      numberVerificationEnabled: getVal("topupgh_number_verification_enabled", "true") === "true",
      dispatchDelayMinutes: (() => {
        const raw = Number(getVal("topupgh_dispatch_delay_minutes", "5"));
        if (!Number.isFinite(raw) || raw < 0) return 5;
        return Math.min(120, Math.floor(raw));
      })(),
    },
    tskconnect: {
      enabled: getVal("tskconnect_enabled", "true") === "true",
      apiKey: getVal("tskconnect_api_key", process.env.TSKCONNECT_API_KEY || ""),
      baseUrl: getVal("tskconnect_base_url", DEFAULT_TSKCONNECT_BASE_URL),
      webhookSecret: getVal("tskconnect_webhook_secret", process.env.TSKCONNECT_WEBHOOK_SECRET || ""),
      numberVerificationEnabled: getVal("tskconnect_number_verification_enabled", "true") === "true",
    },
    ghconnect: {
      enabled: getVal("ghconnect_enabled", "false") === "true",
      apiKey: getVal("ghconnect_api_key", process.env.GHCONNECT_API_KEY || ""),
      baseUrl: getVal("ghconnect_base_url", DEFAULT_GHCONNECT_BASE_URL),
    },
    bigwindata: {
      enabled: getVal("bigwindata_enabled", "false") === "true",
      apiKey: getVal("bigwindata_api_key", process.env.BIGWINDATA_API_KEY || ""),
      baseUrl: getVal("bigwindata_base_url", DEFAULT_BIGWINDATA_BASE_URL),
      webhookSecret: getVal("bigwindata_webhook_secret", process.env.BIGWINDATA_WEBHOOK_SECRET || ""),
    },
    bigwinTelecel: {
      enabled: getVal("bigwin_telecel_enabled", "false") === "true",
      apiKey: getVal("bigwin_telecel_api_key", process.env.BIGWIN_TELECEL_API_KEY || ""),
      baseUrl: getVal("bigwin_telecel_base_url", DEFAULT_BIGWIN_TELECEL_BASE_URL),
    },
  };
}

export function isGhconnectActive(cfg: GhconnectConfig): boolean {
  return cfg.enabled && Boolean(cfg.apiKey && cfg.apiKey.trim().length > 0);
}

export function isBigwindataActive(cfg: BigwindataConfig): boolean {
  return cfg.enabled && Boolean(cfg.apiKey && cfg.apiKey.trim().length > 0);
}

export function isBigwinTelecelActive(cfg: BigwinTelecelConfig): boolean {
  return cfg.enabled && Boolean(cfg.apiKey && cfg.apiKey.trim().length > 0);
}

/**
 * Check if TopUpGH integration is configured with active API key & secret
 */
export function isTopUpGhActive(topupgh: TopUpGhConfig): boolean {
  return (
    topupgh.enabled &&
    Boolean(topupgh.apiKey && topupgh.apiKey.trim().length > 0) &&
    Boolean(topupgh.apiSecret && topupgh.apiSecret.trim().length > 0)
  );
}

/**
 * Check if Tskconnect integration is configured with an active API key
 */
export function isTskconnectActive(tskconnect: TskconnectConfig): boolean {
  return tskconnect.enabled && Boolean(tskconnect.apiKey && tskconnect.apiKey.trim().length > 0);
}

/**
 * Determines whether auto-dispatch should trigger on order creation.
 * If provider routing master switch is disabled, returns false.
 */
export function shouldAutoDispatch(config: ProviderRoutingConfig): boolean {
  if (!config.enabled) {
    return false;
  }
  if (isTopUpGhActive(config.topupgh) || isTskconnectActive(config.tskconnect)) {
    return true;
  }
  return config.autoDispatch;
}

/**
 * Determine which provider serves a given network
 */
export async function getProviderForNetwork(
  network: string,
  packageNameOrType?: string | null
): Promise<ProviderType> {
  const config = await getProviderRoutingConfig();

  // If general provider routing is disabled, all orders remain strictly MANUAL
  if (!config.enabled) {
    return "MANUAL";
  }

  const net = (network || "").trim().toUpperCase();
  const sub = (packageNameOrType || "").trim().toUpperCase();

  // 1. Check for specific subtype matching
  if (net === "MTN" && (sub.includes("XPRESS") || net.includes("XPRESS"))) {
    if (config.networkRoutes["MTN_XPRESS"]) return config.networkRoutes["MTN_XPRESS"];
  }

  if (
    net === "AIRTELTIGO_BIGTIME" ||
    net === "AT_BIGTIME" ||
    net.includes("BIGTIME") ||
    sub.includes("BIGTIME") ||
    sub.includes("BIG TIME")
  ) {
    if (config.networkRoutes["AIRTELTIGO_BIGTIME"]) {
      return config.networkRoutes["AIRTELTIGO_BIGTIME"];
    }
  }

  if (
    net === "AIRTELTIGO_ISHARE" ||
    net === "AT_ISHARE" ||
    net.includes("ISHARE") ||
    sub.includes("ISHARE") ||
    sub.includes("I-SHARE")
  ) {
    if (config.networkRoutes["AIRTELTIGO_ISHARE"]) {
      return config.networkRoutes["AIRTELTIGO_ISHARE"];
    }
  }

  if (net === "AIRTELTIGO" || net === "AT") {
    if (config.networkRoutes["AIRTELTIGO"]) return config.networkRoutes["AIRTELTIGO"];
    if (config.networkRoutes["AIRTELTIGO_ISHARE"]) return config.networkRoutes["AIRTELTIGO_ISHARE"];
    if (config.networkRoutes["AIRTELTIGO_BIGTIME"]) return config.networkRoutes["AIRTELTIGO_BIGTIME"];
  }

  // 2. Direct network key match
  if (config.networkRoutes[net]) {
    return config.networkRoutes[net];
  }

  // 3. Normalized prefix fallback
  for (const base of ["MTN", "TELECEL"]) {
    if (net.startsWith(base) && config.networkRoutes[base]) {
      return config.networkRoutes[base];
    }
  }

  // 4. Configured default provider fallback
  if (config.defaultProvider && config.defaultProvider !== "MANUAL") {
    return config.defaultProvider;
  }

  // 5. Fallback: If Tskconnect is active, return TSKCONNECT; else MANUAL
  if (isTskconnectActive(config.tskconnect)) {
    return "TSKCONNECT";
  }

  return "MANUAL";
}

export const TSK_UNVERIFIED_QUEUE_TAG = "[TSK_UNVERIFIED_QUEUE]";
export const TSK_UNVERIFIED_QUEUE_THRESHOLD = 5;
export const TSK_UNVERIFIED_AUTO_QUEUE_KEY = "tsk_unverified_auto_queue_enabled";

export async function isTskUnverifiedAutoQueueEnabled(): Promise<boolean> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: TSK_UNVERIFIED_AUTO_QUEUE_KEY },
    select: { value: true },
  });
  return row?.value !== "false";
}

export async function setTskUnverifiedAutoQueueEnabled(enabled: boolean): Promise<boolean> {
  await prisma.systemSetting.upsert({
    where: { key: TSK_UNVERIFIED_AUTO_QUEUE_KEY },
    create: { key: TSK_UNVERIFIED_AUTO_QUEUE_KEY, value: enabled ? "true" : "false" },
    update: { value: enabled ? "true" : "false" },
  });
  return enabled;
}

export function isTskUnverifiedQueued(failureReason?: string | null): boolean {
  return typeof failureReason === "string" && failureReason.trim().startsWith(TSK_UNVERIFIED_QUEUE_TAG);
}

/**
 * Dispatch an individual order to its assigned API provider
 */
export async function dispatchOrder(
  orderId: number,
  options: { force?: boolean } = {}
): Promise<ProviderDispatchResult> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { dataPackage: true },
  });

  if (!order) {
    return { success: false, provider: "MANUAL", error: "Order not found" };
  }

  // Orders queued from TSK unverified rejections must ONLY be dispatched by
  // flushTskUnverifiedFallbackQueue (never bounced back to TSK or double-sent).
  if (!options.force && isTskUnverifiedQueued(order.failureReason)) {
    return {
      success: true,
      provider: "TOPUPGH",
      status: "PENDING",
      error: "Order is queued in TSK Unverified -> TopUpGH Fallback Queue (waiting for batch of 5).",
    };
  }

  if (order.status !== "PENDING" && !options.force) {
    return {
      success: true,
      provider: "MANUAL",
      status: order.status,
      error: `Order is already in ${order.status} status`,
    };
  }

  // Sandbox test orders must NEVER be sent to live network providers
  if (order.isSandbox && !options.force) {
    return {
      success: true,
      provider: "MANUAL",
      status: order.status,
      error: "Sandbox test order is isolated from live provider routing.",
    };
  }

  if (order.providerReference && !options.force) {
    const existingProvider = order.providerReference.startsWith("TOPUPGH")
      ? "TOPUPGH"
      : order.providerReference.startsWith("TSKCONNECT")
        ? "TSKCONNECT"
        : order.providerReference.startsWith("GHCONNECT")
          ? "GHCONNECT"
          : order.providerReference.startsWith("BIGWIN_TELECEL")
            ? "BIGWIN_TELECEL"
            : order.providerReference.startsWith("BIGWINDATA")
              ? "BIGWINDATA"
              : "MANUAL";
    return {
      success: true,
      provider: existingProvider,
      status: order.status,
      error: `Order already claimed or dispatched (${order.providerReference})`,
    };
  }

  const config = await getProviderRoutingConfig();

  // If master routing switch is disabled, enforce strict manual export mode
  if (!config.enabled) {
    return {
      success: true,
      provider: "MANUAL",
      error: "Provider routing is currently disabled. Order remains in PENDING for manual export.",
    };
  }

  const provider = await getProviderForNetwork(
    order.network,
    order.dataPackage?.name || order.dataPackage?.description
  );

  if (provider === "MANUAL") {
    return {
      success: true,
      provider: "MANUAL",
      status: "PENDING",
    };
  }

  // -------------------------------------------------------------------------
  // Dispatched to TOPUPGH (requires minimum 5 orders per /orders/create call)
  // -------------------------------------------------------------------------
  if (provider === "TOPUPGH") {
    if (!config.topupgh.enabled || !config.topupgh.apiKey || !config.topupgh.apiSecret) {
      return {
        success: false,
        provider: "TOPUPGH",
        error: "TopUpGH integration is disabled or missing API key/secret in settings.",
      };
    }

    // Gather all queued PENDING, non-sandbox, un-dispatched orders routed to TOPUPGH
    const pendingCandidates = await prisma.order.findMany({
      where: {
        status: "PENDING",
        isSandbox: false,
        providerReference: null,
      },
      include: { dataPackage: true },
      orderBy: { createdAt: "asc" },
      take: 300,
    });

    const topupghQueue: typeof pendingCandidates = [];
    for (const candidate of pendingCandidates) {
      if (isTskUnverifiedQueued(candidate.failureReason)) continue;
      const p = await getProviderForNetwork(
        candidate.network,
        candidate.dataPackage?.name || candidate.dataPackage?.description
      );
      if (p === "TOPUPGH") {
        topupghQueue.push(candidate);
      }
    }

    // Ensure the requested order is included when force=true
    if (!topupghQueue.some((o) => o.id === order.id)) {
      topupghQueue.unshift(order);
    }

    if (!isTopUpGhBatchDue(topupghQueue, config.topupgh.dispatchDelayMinutes) && !options.force) {
      const queueMsg = formatTopUpGhTimerMessage(topupghQueue, config.topupgh.dispatchDelayMinutes);
      await prisma.order.update({
        where: { id: order.id },
        data: {
          provider: "TOPUPGH",
          failureReason: queueMsg,
        },
      });
      return {
        success: true,
        provider: "TOPUPGH",
        status: "PENDING",
        error: queueMsg,
      };
    }

    const batchRes = await dispatchTopUpGhOrdersGroup(topupghQueue.slice(0, 300), config, {
      allowUnderMin: Boolean(options.force),
    });
    const mine = batchRes.find((r) => r.orderId === order.id);
    return (
      mine?.result ?? {
        success: false,
        provider: "TOPUPGH",
        error: "TopUpGH batch dispatch did not return a result for this order.",
      }
    );
  }

  // -------------------------------------------------------------------------
  // Dispatched to TSKCONNECT
  // -------------------------------------------------------------------------
  if (provider === "TSKCONNECT") {
    if (!config.tskconnect.enabled || !config.tskconnect.apiKey) {
      return {
        success: false,
        provider: "TSKCONNECT",
        error: "Tskconnect integration is disabled or missing API key in settings.",
      };
    }

    const client = new TskconnectClient(config.tskconnect);
    const tskStartTime = Date.now();
    const carrier = normalizeTskconnectNetwork(order.network);
    const packageId = resolveTskconnectPackageId(
      order.network,
      order.gbAmount,
      order.dataPackage?.providerProductId
    );
    // Always use a unique, deterministic per-order reference & idempotency key so
    // multi-item cart orders (which share order.externalReference) never collide.
    const reference = generateTskconnectReference(order.id);
    const idempotencyKey = reference;

    let cleanRecipient = order.phoneNumber.trim();
    if (cleanRecipient.startsWith("+233")) cleanRecipient = "0" + cleanRecipient.slice(4);
    else if (cleanRecipient.startsWith("233")) cleanRecipient = "0" + cleanRecipient.slice(3);

    const submitPayload = {
      network: carrier,
      packageId,
      recipient: cleanRecipient,
      reference,
      idempotencyKey,
    };

    const tskLockRef = `TSKCONNECT_LOCK:${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
    if (!options.force) {
      const claim = await prisma.order.updateMany({
        where: {
          id: order.id,
          status: "PENDING",
          isSandbox: false,
          providerReference: null,
        },
        data: {
          provider: "TSKCONNECT",
          providerReference: tskLockRef,
        },
      });
      if (claim.count === 0) {
        return {
          success: true,
          provider: "TSKCONNECT",
          status: "PROCESSING",
          error: "Order already claimed or dispatched by another request.",
        };
      }
    }

    try {
      const submitRes = await client.submitOrder(submitPayload);
      const durationMs = Date.now() - tskStartTime;

      const tskOrderId = submitRes.data?.orderId || reference;
      const providerRef = `TSKCONNECT:${tskOrderId}`;
      const rawStatus = submitRes.data?.status || "PENDING";
      const mappedStatus = mapTskconnectStatus(rawStatus);

      await prisma.order.update({
        where: { id: order.id },
        data: {
          provider: "TSKCONNECT",
          providerReference: providerRef,
          // NEVER overwrite an existing Paystack/portal externalReference (e.g. BUY-*),
          // because settleBuyNowCheckout() relies on it for idempotency!
          ...(order.externalReference ? {} : { externalReference: submitRes.data?.reference || reference }),
          failureReason: null,
        },
      });

      // Record Order API Log
      await recordOrderApiLog({
        orderId: order.id,
        provider: "TSKCONNECT",
        action: "SUBMIT_ORDER",
        endpoint: `${config.tskconnect.baseUrl || DEFAULT_TSKCONNECT_BASE_URL}/orders`,
        method: "POST",
        requestPayload: submitPayload,
        responsePayload: submitRes,
        statusCode: 201,
        success: true,
        providerReference: providerRef,
        durationMs,
      });

      const targetStatus: "PENDING" | "PROCESSING" | "SUCCESS" | "FAILED" | "CANCELLED" | "REFUNDED" =
        ["SUCCESS", "FAILED", "CANCELLED", "REFUNDED"].includes(mappedStatus)
          ? mappedStatus
          : "PROCESSING";

      if (targetStatus !== order.status) {
        await changeOrderStatus(
          order.id,
          targetStatus,
          `Dispatched to Tskconnect (${carrier} ${packageId}, Order ID: ${tskOrderId})`,
          { id: "system", label: "Tskconnect Gateway" },
          { force: true }
        );
      } else {
        await prisma.orderStatusHistory.create({
          data: {
            orderId: order.id,
            status: order.status,
            previousStatus: order.status,
            note: `Dispatched to Tskconnect (${carrier} ${packageId}, Order ID: ${tskOrderId})`,
            changedBy: "Tskconnect Gateway",
          },
        });
      }

      return {
        success: true,
        provider: "TSKCONNECT",
        providerReference: providerRef,
        status: targetStatus,
        raw: submitRes,
      };
    } catch (err: any) {
      const durationMs = Date.now() - tskStartTime;
      const rawErrMsg = err?.message || "Failed to dispatch order to Tskconnect";
      const lowerErrMsg = typeof rawErrMsg === "string" ? rawErrMsg.toLowerCase() : "";
      const isUnverified =
        err?.code === "UNVERIFIED_NUMBER" ||
        lowerErrMsg.includes("unverified") ||
        lowerErrMsg.includes("not been verified") ||
        lowerErrMsg.includes("not verified") ||
        lowerErrMsg.includes("submit the number for verification") ||
        lowerErrMsg.includes("needs verification") ||
        lowerErrMsg.includes("requires verification") ||
        lowerErrMsg.includes("must be verified");
      const errMsg = isUnverified
        ? `Unverified number: ${rawErrMsg}`
        : sanitizeCustomerFacingText(rawErrMsg) || "Delivery processing failed";

      if (isUnverified && carrier === "MTN") {
        try {
          const { recordUnverifiedMtnNumber } = await import("../mtn-verification");
          await recordUnverifiedMtnNumber({ number: order.phoneNumber });
          const canonical = normalizeGhanaPhoneNumber(order.phoneNumber);
          await prisma.blockedMtnNumber.updateMany({
            where: { normalizedNumber: canonical },
            data: { status: "REJECTED" },
          });
          await prisma.acceptedMtnNumber.deleteMany({
            where: { normalizedNumber: canonical },
          });
        } catch {}
      }

      const autoQueueEnabled = isUnverified ? await isTskUnverifiedAutoQueueEnabled() : false;
      const queuedNote = isUnverified
        ? autoQueueEnabled
          ? `${TSK_UNVERIFIED_QUEUE_TAG} Unverified on TSK: ${rawErrMsg}`
          : `[Provider Failed] Unverified on TSK: ${rawErrMsg}`
        : errMsg;

      await prisma.order.updateMany({
        where: {
          id: order.id,
          ...(options.force ? {} : { providerReference: tskLockRef }),
        },
        data: {
          providerReference: null,
          failureReason: queuedNote,
          ...(isUnverified
            ? { status: "PENDING", provider: autoQueueEnabled ? "TOPUPGH" : "MANUAL" }
            : {}),
        },
      });

      await recordOrderApiLog({
        orderId: order.id,
        provider: "TSKCONNECT",
        action: "SUBMIT_ORDER",
        endpoint: `${config.tskconnect.baseUrl || DEFAULT_TSKCONNECT_BASE_URL}/orders`,
        method: "POST",
        requestPayload: submitPayload,
        responsePayload: err?.rawResponse || { error: errMsg, code: err?.code },
        statusCode: err?.status || 500,
        success: false,
        errorMessage: isUnverified ? queuedNote : errMsg,
        providerReference: `TSKCONNECT:${reference}`,
        durationMs,
      });

      await prisma.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: isUnverified ? "PENDING" : order.status,
          previousStatus: order.status,
          note: isUnverified
            ? autoQueueEnabled
              ? `Queued in TSK Unverified -> TopUpGH Fallback Queue (unverified on TSK): ${rawErrMsg}`
              : `Held on manual PENDING (auto-queue OFF; unverified on TSK): ${rawErrMsg}`
            : `Dispatch failed: ${errMsg}`,
          changedBy: "Tskconnect Gateway",
        },
      });

      // If auto-queue is enabled and this unverified rejection brought the fallback queue to 5+, flush immediately to TopUpGH.
      if (isUnverified && autoQueueEnabled) {
        await flushTskUnverifiedFallbackQueue({ trigger: "auto_threshold" }).catch(() => null);
        return {
          success: true,
          provider: "TOPUPGH",
          status: "PENDING",
          error: queuedNote,
        };
      }
      if (isUnverified && !autoQueueEnabled) {
        return {
          success: false,
          provider: "MANUAL",
          status: "PENDING",
          error: queuedNote,
        };
      }

      return {
        success: false,
        provider: "TSKCONNECT",
        error: errMsg,
      };
    }
  }

  // -------------------------------------------------------------------------
  // Dispatched to GHCONNECT (ghdataconnect.com)
  // -------------------------------------------------------------------------
  if (provider === "GHCONNECT") {
    if (!config.ghconnect.enabled || !config.ghconnect.apiKey) {
      return {
        success: false,
        provider: "GHCONNECT",
        error: "GHConnect integration is disabled or missing API key in settings.",
      };
    }

    const startTime = Date.now();
    const client = new GhconnectClient(config.ghconnect);
    const reference = `GHC-${order.id}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const lockRef = `GHCONNECT_LOCK:${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;

    // Atomic claim lock so concurrent workers can never double-send the same order
    const claim = await prisma.order.updateMany({
      where: { id: order.id, status: "PENDING", providerReference: null },
      data: { provider: "GHCONNECT", providerReference: lockRef },
    });
    if (claim.count === 0) {
      return {
        success: true,
        provider: "GHCONNECT",
        status: "PROCESSING",
        error: "Order already claimed or dispatched by another request.",
      };
    }

    const pkgText = `${order.network} ${order.dataPackage?.name || ""} ${order.dataPackage?.description || ""}`.toLowerCase();
    const isIshare = pkgText.includes("ishare");
    const ghNet = isIshare
      ? "atishare"
      : pkgText.includes("bigtime")
      ? "atbigtime"
      : pkgText.includes("telecel") || pkgText.includes("vodafone")
      ? "telecel"
      : "mtn";

    try {
      const res = isIshare
        ? await client.createIshareBundleOrder({
            reference,
            msisdn: order.phoneNumber,
            capacityGb: Number(order.gbAmount),
          })
        : await client.purchaseBundle({
            network: ghNet,
            reference,
            msisdn: order.phoneNumber,
            capacityGb: Number(order.gbAmount),
          });

      const durationMs = Date.now() - startTime;
      const provRef = `GHCONNECT:${res.reference || reference}`;
      const mappedImmediate = mapGenericProviderStatus(String(res.status || res.raw?.data?.status || ""));
      const isInstantSuccess = mappedImmediate === "SUCCESS";

      await prisma.order.update({
        where: { id: order.id },
        data: {
          provider: "GHCONNECT",
          status: isInstantSuccess ? "PROCESSING" : "PROCESSING",
          providerReference: provRef,
          failureReason: null,
        },
      });

      if (isInstantSuccess) {
        await changeOrderStatus(
          order.id,
          "SUCCESS",
          `Completed instantly on GHConnect (${res.reference || reference})`,
          { id: "system", label: "GHConnect Gateway" },
          { force: true }
        );
      }

      await recordOrderApiLog({
        orderId: order.id,
        provider: "GHCONNECT",
        action: "SUBMIT_ORDER",
        endpoint: `${config.ghconnect.baseUrl || DEFAULT_GHCONNECT_BASE_URL}/${isIshare ? "v1/createIshareBundleOrder" : "v1/purchaseBundle"}`,
        method: "POST",
        requestPayload: { network: ghNet, reference, msisdn: order.phoneNumber, capacityGb: order.gbAmount },
        responsePayload: res.raw || res,
        statusCode: 200,
        success: true,
        providerReference: provRef,
        durationMs,
      });

      return {
        success: true,
        provider: "GHCONNECT",
        providerReference: provRef,
        status: isInstantSuccess ? "SUCCESS" : "PROCESSING",
        raw: res,
      };
    } catch (err: any) {
      // Release atomic lock so admin can inspect/retry cleanly
      await prisma.order.updateMany({
        where: { id: order.id, providerReference: lockRef },
        data: { providerReference: null },
      }).catch(() => {});
      const durationMs = Date.now() - startTime;
      const errMsg = err?.message || "GHConnect dispatch failed";
      const isInsuff = /insufficient\s+(?:balance|funds|wallet|credit)|not\s+enough\s+(?:balance|funds)/i.test(errMsg);
      const heldReason = isInsuff ? `[Provider Failed] GHConnect: ${errMsg}` : errMsg;
      if (!(await isOrderAdminLocked(order.id))) {
        await prisma.$transaction([
          prisma.order.update({
            where: { id: order.id },
            data: { status: "PENDING", failureReason: heldReason },
          }),
          prisma.orderStatusHistory.create({
            data: {
              orderId: order.id,
              previousStatus: order.status,
              status: "PENDING",
              changedBy: "GHConnect Gateway",
              note: heldReason,
            },
          }),
        ]).catch(() => {});
      }
      await recordOrderApiLog({
        orderId: order.id,
        provider: "GHCONNECT",
        action: "SUBMIT_ORDER",
        endpoint: `${config.ghconnect.baseUrl || DEFAULT_GHCONNECT_BASE_URL}/v1/purchaseBundle`,
        method: "POST",
        requestPayload: { network: ghNet, reference, msisdn: order.phoneNumber, capacityGb: order.gbAmount },
        responsePayload: err?.rawResponse || { error: errMsg },
        statusCode: err?.status || 500,
        success: false,
        errorMessage: errMsg,
        durationMs,
      });
      return { success: false, provider: "GHCONNECT", status: "PENDING", error: heldReason };
    }
  }

  // -------------------------------------------------------------------------
  // Dispatched to BIGWINDATA (bigwindatagh.com)
  // -------------------------------------------------------------------------
  if (provider === "BIGWINDATA") {
    if (!config.bigwindata.enabled || !config.bigwindata.apiKey) {
      return {
        success: false,
        provider: "BIGWINDATA",
        error: "BigWin Data integration is disabled or missing API key in settings.",
      };
    }

    const startTime = Date.now();
    const client = new BigwindataClient(config.bigwindata);
    // Deterministic per-order idempotency key so retries never create duplicate provider orders
    const idempotencyKey = `BWD-ORD-${order.id}`;
    const bwdLockRef = `BIGWINDATA_LOCK:${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;

    if (!options.force) {
      const claim = await prisma.order.updateMany({
        where: {
          id: order.id,
          status: "PENDING",
          isSandbox: false,
          providerReference: null,
        },
        data: {
          provider: "BIGWINDATA",
          providerReference: bwdLockRef,
        },
      });
      if (claim.count === 0) {
        return {
          success: true,
          provider: "BIGWINDATA",
          status: "PROCESSING",
          error: "Order already claimed or dispatched by another request.",
        };
      }
    }

    try {
      const bundleId = await client.resolveBundleId(
        order.network,
        Number(order.gbAmount),
        order.dataPackage?.name || order.dataPackage?.description
      );
      const res = await client.purchase({
        bundleId,
        recipient: order.phoneNumber,
        idempotencyKey,
      });

      const durationMs = Date.now() - startTime;
      const provRef = `BIGWINDATA:${res.reference || res.orderId}`;

      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: "PROCESSING",
          provider: "BIGWINDATA",
          providerReference: provRef,
          failureReason: null,
        },
      });

      await recordOrderApiLog({
        orderId: order.id,
        provider: "BIGWINDATA",
        action: "SUBMIT_ORDER",
        endpoint: `${config.bigwindata.baseUrl || DEFAULT_BIGWINDATA_BASE_URL}/purchase`,
        method: "POST",
        requestPayload: { bundleId, recipient: order.phoneNumber, idempotencyKey },
        responsePayload: res,
        statusCode: 200,
        success: true,
        providerReference: provRef,
        durationMs,
      });

      return { success: true, provider: "BIGWINDATA", providerReference: provRef, status: "PROCESSING", price: res.price, raw: res };
    } catch (err: any) {
      const durationMs = Date.now() - startTime;
      const errMsg = err?.message || "BigWin Data dispatch failed";
      const isInsuff = /insufficient\s+(?:balance|funds|wallet|credit)|not\s+enough\s+(?:balance|funds)/i.test(errMsg);
      const isAmbiguousTimeout = /timeout|timed\s*out|econnreset|socket\s*hang\s*up|abort/i.test(errMsg);
      const heldReason = isInsuff
        ? `[Provider Failed] BigWin Data: ${errMsg}`
        : isAmbiguousTimeout
          ? `[Provider Check Required] BigWin Data timeout (${idempotencyKey}): ${errMsg}`
          : errMsg;
      if (!(await isOrderAdminLocked(order.id))) {
        await prisma.$transaction([
          prisma.order.updateMany({
            where: {
              id: order.id,
              ...(options.force ? {} : { providerReference: bwdLockRef }),
            },
            data: {
              status: "PENDING",
              // Only release the lock on definite errors; on ambiguous timeouts keep a marker to prevent double-send!
              providerReference: isAmbiguousTimeout ? `BIGWINDATA_CHECK:${idempotencyKey}` : null,
              failureReason: heldReason,
            },
          }),
          prisma.orderStatusHistory.create({
            data: {
              orderId: order.id,
              previousStatus: order.status,
              status: "PENDING",
              changedBy: "BigWin Data Gateway",
              note: heldReason,
            },
          }),
        ]).catch(() => {});
      }
      await recordOrderApiLog({
        orderId: order.id,
        provider: "BIGWINDATA",
        action: "SUBMIT_ORDER",
        endpoint: `${config.bigwindata.baseUrl || DEFAULT_BIGWINDATA_BASE_URL}/purchase`,
        method: "POST",
        requestPayload: { recipient: order.phoneNumber, idempotencyKey },
        responsePayload: { error: errMsg },
        statusCode: 500,
        success: false,
        errorMessage: errMsg,
        durationMs,
      });
      return { success: false, provider: "BIGWINDATA", status: "PENDING", error: heldReason };
    }
  }

  // -------------------------------------------------------------------------
  // Dispatched to BIGWIN_TELECEL (bigwinportal.com)
  // -------------------------------------------------------------------------
  if (provider === "BIGWIN_TELECEL") {
    if (!config.bigwinTelecel.enabled || !config.bigwinTelecel.apiKey) {
      return {
        success: false,
        provider: "BIGWIN_TELECEL",
        error: "BigWin Portal (Telecel) integration is disabled or missing API key in settings.",
      };
    }

    const startTime = Date.now();
    const client = new BigwinTelecelClient(config.bigwinTelecel);
    // Deterministic per-order reference so retries never create duplicate provider orders
    const reference = `BWT-ORD-${order.id}`;
    const bwtLockRef = `BIGWIN_TELECEL_LOCK:${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;

    if (!options.force) {
      const claim = await prisma.order.updateMany({
        where: {
          id: order.id,
          status: "PENDING",
          isSandbox: false,
          providerReference: null,
        },
        data: {
          provider: "BIGWIN_TELECEL",
          providerReference: bwtLockRef,
        },
      });
      if (claim.count === 0) {
        return {
          success: true,
          provider: "BIGWIN_TELECEL",
          status: "PROCESSING",
          error: "Order already claimed or dispatched by another request.",
        };
      }
    }

    try {
      const res = await client.sendDataBundle({
        phone: order.phoneNumber,
        dataGB: Number(order.gbAmount),
        reference,
      });

      const durationMs = Date.now() - startTime;
      const provRef = `BIGWIN_TELECEL:${res.transactionId || res.reference || reference}`;

      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: "PROCESSING",
          provider: "BIGWIN_TELECEL",
          providerReference: provRef,
          failureReason: null,
        },
      });

      await recordOrderApiLog({
        orderId: order.id,
        provider: "BIGWIN_TELECEL",
        action: "SUBMIT_ORDER",
        endpoint: `${config.bigwinTelecel.baseUrl || DEFAULT_BIGWIN_TELECEL_BASE_URL}/api/v1/share/send`,
        method: "POST",
        requestPayload: { phone: order.phoneNumber, dataGB: Number(order.gbAmount), reference },
        responsePayload: res.raw || res,
        statusCode: 200,
        success: true,
        providerReference: provRef,
        durationMs,
      });

      return { success: true, provider: "BIGWIN_TELECEL", providerReference: provRef, status: "PROCESSING", raw: res };
    } catch (err: any) {
      const durationMs = Date.now() - startTime;
      const errMsg = err?.message || "BigWin Portal dispatch failed";
      const isInsuff = /insufficient\s+(?:balance|funds|wallet|credit)|not\s+enough\s+(?:balance|funds)/i.test(errMsg);
      const isAmbiguousTimeout = /timeout|timed\s*out|econnreset|socket\s*hang\s*up|abort/i.test(errMsg);
      const heldReason = isInsuff
        ? `[Provider Failed] BigWin Portal: ${errMsg}`
        : isAmbiguousTimeout
          ? `[Provider Check Required] BigWin Portal timeout (${reference}): ${errMsg}`
          : errMsg;
      if (!(await isOrderAdminLocked(order.id))) {
        await prisma.$transaction([
          prisma.order.updateMany({
            where: {
              id: order.id,
              ...(options.force ? {} : { providerReference: bwtLockRef }),
            },
            data: {
              status: "PENDING",
              providerReference: isAmbiguousTimeout ? `BIGWIN_TELECEL_CHECK:${reference}` : null,
              failureReason: heldReason,
            },
          }),
          prisma.orderStatusHistory.create({
            data: {
              orderId: order.id,
              previousStatus: order.status,
              status: "PENDING",
              changedBy: "BigWin Portal Gateway",
              note: heldReason,
            },
          }),
        ]).catch(() => {});
      }
      await recordOrderApiLog({
        orderId: order.id,
        provider: "BIGWIN_TELECEL",
        action: "SUBMIT_ORDER",
        endpoint: `${config.bigwinTelecel.baseUrl || DEFAULT_BIGWIN_TELECEL_BASE_URL}/api/v1/share/send`,
        method: "POST",
        requestPayload: { phone: order.phoneNumber, dataGB: Number(order.gbAmount), reference },
        responsePayload: { error: errMsg },
        statusCode: 500,
        success: false,
        errorMessage: errMsg,
        durationMs,
      });
      return { success: false, provider: "BIGWIN_TELECEL", status: "PENDING", error: heldReason };
    }
  }

  return { success: false, provider, error: `Unsupported or unconfigured provider: ${provider}` };
}

/**
 * Normalizes a Ghanaian phone number to its last 9 digits for robust matching across formats
 */
export function normalizePhoneLast9(phone: string | null | undefined): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

/**
 * Synchronizes an order dispatched to Tskconnect by polling its status endpoint.
 */
export async function forwardNotReceivedToTskconnect(
  orderId: number,
  reportId: string,
  params: {
    reason: string;
    message?: string | null;
    actorLabel?: string;
  }
): Promise<{
  forwarded: boolean;
  skipped?: boolean;
  remoteReportId?: string;
  error?: string;
}> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      provider: true,
      providerReference: true,
      phoneNumber: true,
    },
  });

  if (!order) {
    return { forwarded: false, skipped: true, error: "Order not found" };
  }

  const provRef = (order.providerReference || "").trim();
  if (!provRef.startsWith("TSKCONNECT:")) {
    return { forwarded: false, skipped: true };
  }

  const rawTskOrderId = provRef.replace(/^TSKCONNECT:/, "").trim();
  if (
    !rawTskOrderId ||
    rawTskOrderId.includes("_LOCK:") ||
    rawTskOrderId.includes("_CHECK:")
  ) {
    return { forwarded: false, skipped: true, error: "Order does not have a finalized TSKCONNECT ID yet." };
  }

  const config = await getProviderRoutingConfig();
  if (!config.tskconnect.enabled || !config.tskconnect.apiKey) {
    return { forwarded: false, skipped: true, error: "Tskconnect integration is not enabled." };
  }

  const client = new TskconnectClient(config.tskconnect);
  const endpoint = `${config.tskconnect.baseUrl || DEFAULT_TSKCONNECT_BASE_URL}/orders/${encodeURIComponent(rawTskOrderId)}/not-received`;
  const startTime = Date.now();
  const appBaseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    "https://topit9.com"
  ).replace(/\/+$/, "");
  const callbackUrl = `${appBaseUrl}/api/webhooks/providers/tskconnect`;
  const callbackSigningSecret = (
    config.tskconnect.webhookSecret ||
    process.env.TSKCONNECT_WEBHOOK_SECRET ||
    ""
  ).trim() || undefined;
  const payload = {
    reason: params.reason,
    message: params.message ?? null,
    number: order.phoneNumber,
    callbackUrl,
    callbackSigningSecret,
  };

  try {
    const res = await client.submitNotReceivedReport(rawTskOrderId, payload);
    const durationMs = Date.now() - startTime;
    const remoteReportId = res.data?.report?.reportId || undefined;

    await recordOrderApiLog({
      orderId: order.id,
      provider: "TSKCONNECT",
      action: "NOT_RECEIVED_REPORT",
      endpoint,
      method: "POST",
      requestPayload: {
        reason: payload.reason,
        message: payload.message,
        number: payload.number,
        callbackUrl: payload.callbackUrl,
      },
      responsePayload: res,
      statusCode: 201,
      success: true,
      providerReference: provRef,
      durationMs,
    });

    const existingReport = await prisma.deliveryReport.findUnique({
      where: { id: reportId },
      select: { adminNote: true },
    });
    const noteTag = `[TSK05 NR Submitted${remoteReportId ? `: ${remoteReportId}` : ""}]`;
    const nextAdminNote = existingReport?.adminNote
      ? `${existingReport.adminNote}\n${noteTag}`
      : noteTag;

    await prisma.deliveryReport.update({
      where: { id: reportId },
      data: {
        adminNote: nextAdminNote,
        events: {
          create: {
            type: "INVESTIGATION_STARTED",
            message: "Escalated for delivery investigation.",
            actorLabel: "System",
          },
        },
      },
    });

    return { forwarded: true, remoteReportId };
  } catch (err: any) {
    const durationMs = Date.now() - startTime;
    const statusCode = err?.status || 500;
    const errMsg = err?.message || "Failed to forward Not Received report to Tskconnect";
    const alreadyExists =
      statusCode === 409 &&
      (err?.code === "NOT_RECEIVED_ALREADY_EXISTS" ||
        String(errMsg).toLowerCase().includes("already exists"));

    await recordOrderApiLog({
      orderId: order.id,
      provider: "TSKCONNECT",
      action: "NOT_RECEIVED_REPORT",
      endpoint,
      method: "POST",
      requestPayload: {
        reason: payload.reason,
        message: payload.message,
        number: payload.number,
        callbackUrl: payload.callbackUrl,
      },
      responsePayload: err?.rawResponse || { error: errMsg, code: err?.code },
      statusCode,
      success: alreadyExists,
      errorMessage: alreadyExists ? `Already reported on TSK05: ${errMsg}` : errMsg,
      providerReference: provRef,
      durationMs,
    });

    const existingReport = await prisma.deliveryReport.findUnique({
      where: { id: reportId },
      select: { adminNote: true },
    });
    const noteTag = alreadyExists
      ? `[TSK05 NR Already Exists: ${errMsg}]`
      : `[TSK05 NR Forward Failed (${statusCode}): ${errMsg}]`;
    const nextAdminNote = existingReport?.adminNote
      ? `${existingReport.adminNote}\n${noteTag}`
      : noteTag;

    await prisma.deliveryReport.update({
      where: { id: reportId },
      data: { adminNote: nextAdminNote },
    }).catch(() => {});

    return { forwarded: alreadyExists, error: errMsg };
  }
}

export async function syncTskconnectOrder(
  orderIdOrRecord: number | {
    id: number;
    status: string;
    providerReference: string | null;
    updatedAt: Date;
    externalReference?: string | null;
  },
  actorLabel = "Automatic Status Poller",
  options: { forceCheck?: boolean } = {}
): Promise<{ changed: boolean; previousStatus?: string; newStatus?: string; error?: string }> {
  const orderId = typeof orderIdOrRecord === "number" ? orderIdOrRecord : orderIdOrRecord.id;

  const order = typeof orderIdOrRecord === "number"
    ? await prisma.order.findUnique({ where: { id: orderId } })
    : orderIdOrRecord;

  if (!order) {
    return { changed: false, error: "Order not found" };
  }

  // Only sync orders that actually belong to Tskconnect — never send
  // TopUpGH / BigWinData / GHConnect / storefront references or temporary *_LOCK:/*_CHECK: markers to Tskconnect.
  const provRef = (order.providerReference || "").trim();
  if (provRef.includes("_LOCK:") || provRef.includes("_CHECK:")) {
    return { changed: false };
  }
  const isTskOrder =
    provRef.startsWith("TSKCONNECT:") ||
    ("provider" in order && (order as { provider?: string | null }).provider === "TSKCONNECT");
  if (!isTskOrder) {
    return { changed: false };
  }

  const config = await getProviderRoutingConfig();
  if (!config.tskconnect.enabled || !config.tskconnect.apiKey) {
    return { changed: false, error: "Tskconnect integration is not enabled or missing API key." };
  }

  const rawRef = order.providerReference?.replace(/^TSKCONNECT:/, "").trim();
  const queryKey = rawRef || order.externalReference;
  if (!queryKey) {
    return { changed: false, error: "No providerReference or externalReference on order." };
  }

  const client = new TskconnectClient(config.tskconnect);
  const startTime = Date.now();

  try {
    let orderRes: any = null;
    try {
      if (rawRef) {
        orderRes = await client.getOrderById(rawRef);
      } else if (order.externalReference) {
        orderRes = await client.getOrderByReference(order.externalReference);
      }
    } catch (e: any) {
      if (order.externalReference && rawRef) {
        try {
          orderRes = await client.getOrderByReference(order.externalReference);
        } catch {}
      }
      if (!orderRes) throw e;
    }

    const durationMs = Date.now() - startTime;
    const orderData = orderRes?.data || orderRes;
    const rawStatus = orderData?.status;
    const mapped = mapTskconnectStatus(rawStatus);

    await recordOrderApiLog({
      orderId: order.id,
      provider: "TSKCONNECT",
      action: "SYNC_ORDER",
      endpoint: `${config.tskconnect.baseUrl || DEFAULT_TSKCONNECT_BASE_URL}/orders/${queryKey}`,
      method: "GET",
      responsePayload: orderRes,
      statusCode: 200,
      success: true,
      providerReference: order.providerReference || `TSKCONNECT:${queryKey}`,
      durationMs,
    });

    if (mapped === "FAILED") {
      await flagProviderFailedPending(
        order.id,
        orderData?.failureReason || `Order failed upstream on Tskconnect (${rawStatus})`,
        actorLabel
      );
      return { changed: true, previousStatus: order.status, newStatus: "PENDING" };
    }

    if (mapped !== order.status && ["SUCCESS", "PROCESSING", "CANCELLED", "REFUNDED"].includes(mapped)) {
      const reason = `Status updated to ${mapped} from Tskconnect`;

      await changeOrderStatus(
        order.id,
        mapped,
        reason,
        { id: "system", label: actorLabel },
        { force: true }
      );
      return { changed: true, previousStatus: order.status, newStatus: mapped };
    }

    return { changed: false, previousStatus: order.status, newStatus: order.status };
  } catch (err: any) {
    const durationMs = Date.now() - startTime;
    await recordOrderApiLog({
      orderId: order.id,
      provider: "TSKCONNECT",
      action: "SYNC_ORDER",
      endpoint: `${config.tskconnect.baseUrl || DEFAULT_TSKCONNECT_BASE_URL}/orders/${queryKey}`,
      method: "GET",
      responsePayload: err?.rawResponse || { error: err?.message },
      statusCode: err?.status || 500,
      success: false,
      errorMessage: err?.message,
      providerReference: order.providerReference || `TSKCONNECT:${queryKey}`,
      durationMs,
    });
    return { changed: false, error: err?.message || "Sync failed" };
  }
}

/**
 * Reconciles OrderBatch records, ensuring recipient counts, total GB, total amount,
 * and batch status are strictly accurate based on child orders.
 */
export async function splitMultiDispatchBatches(): Promise<void> {
  try {
    const activeBatches = await prisma.orderBatch.findMany({
      where: {
        status: { in: ["PENDING", "PROCESSING"] },
      },
      include: {
        _count: { select: { orders: true } },
      },
      take: 50,
      orderBy: { createdAt: "desc" },
    });

    for (const b of activeBatches) {
      const actualCount = b._count.orders;
      if (actualCount === 0) {
        await prisma.orderBatch.delete({ where: { id: b.id } }).catch(() => {});
      } else {
        const aggregates = await prisma.order.aggregate({
          where: { batchId: b.id },
          _sum: { gbAmount: true, amount: true },
        });
        const currentGb = aggregates._sum.gbAmount || 0;
        const currentAmt = aggregates._sum.amount || 0;

        if (actualCount !== b.totalRecipients || currentGb !== b.totalGb || currentAmt !== b.totalAmount) {
          await prisma.orderBatch.update({
            where: { id: b.id },
            data: {
              totalRecipients: actualCount,
              totalGb: currentGb,
              totalAmount: currentAmt,
            },
          });
        }
        const { recomputeBatchStatus } = await import("../orders");
        await recomputeBatchStatus(b.id);
      }
    }
  } catch (err) {
    console.error("[splitMultiDispatchBatches] Error:", err);
  }
}

const TOPUPGH_MAX_BATCH_SIZE = 50;

function getTopUpGhOldestOrderTime(orders: Array<{ createdAt?: Date | string }>): number {
  let oldest = Date.now();
  for (const o of orders) {
    if (!o.createdAt) continue;
    const t = o.createdAt instanceof Date ? o.createdAt.getTime() : Date.parse(String(o.createdAt));
    if (Number.isFinite(t) && t < oldest) oldest = t;
  }
  return oldest;
}

function isTopUpGhBatchDue(
  orders: Array<{ createdAt?: Date | string }>,
  delayMinutes: number
): boolean {
  if (orders.length === 0) return false;
  // Auto-dispatch immediately once the queue reaches the max batch size (50 orders)
  if (orders.length >= TOPUPGH_MAX_BATCH_SIZE) return true;
  if (delayMinutes <= 0) return true;
  const oldestMs = getTopUpGhOldestOrderTime(orders);
  return Date.now() - oldestMs >= delayMinutes * 60_000;
}

function formatTopUpGhTimerMessage(
  orders: Array<{ createdAt?: Date | string }>,
  delayMinutes: number
): string {
  const oldestMs = getTopUpGhOldestOrderTime(orders);
  const remainingMs = Math.max(0, delayMinutes * 60_000 - (Date.now() - oldestMs));
  const remainingMins = Math.max(1, Math.ceil(remainingMs / 60_000));
  return `Queued for TopUpGH batch dispatch (${orders.length}/${TOPUPGH_MAX_BATCH_SIZE}; sends at ${TOPUPGH_MAX_BATCH_SIZE} orders or in ~${remainingMins} min).`;
}

async function dispatchTopUpGhOrdersGroup(
  orders: Array<{
    id: number;
    network: string;
    phoneNumber: string;
    gbAmount: number;
    status: string;
    createdAt?: Date | string;
  }>,
  config: ProviderRoutingConfig,
  options: { allowUnderMin?: boolean; skipTimer?: boolean } = {}
): Promise<Array<{ orderId: number; result: ProviderDispatchResult }>> {
  const results: Array<{ orderId: number; result: ProviderDispatchResult }> = [];
  if (orders.length === 0) return results;

  const client = new TopUpGhClient(config.topupgh);

  for (let i = 0; i < orders.length; i += TOPUPGH_MAX_BATCH_SIZE) {
    let candidateChunk = orders.slice(i, i + TOPUPGH_MAX_BATCH_SIZE);

    // Automated dispatch guard: never auto-resend orders held after a provider
    // failure or manually set to PENDING by an admin.
    if (!options.allowUnderMin && candidateChunk.length > 0) {
      const chunkRows = await prisma.order.findMany({
        where: { id: { in: candidateChunk.map((o) => o.id) } },
        select: { id: true, failureReason: true },
      });
      const reasonMap = new Map(chunkRows.map((r) => [r.id, r.failureReason]));
      const allowed: typeof candidateChunk = [];
      for (const o of candidateChunk) {
        if (isProviderFailedHeld(reasonMap.get(o.id))) {
          results.push({
            orderId: o.id,
            result: {
              success: false,
              provider: "TOPUPGH",
              status: "PENDING",
              error: "Held on PENDING after provider failure — will not auto-resend.",
            },
          });
          continue;
        }
        if (await isOrderAdminLocked(o.id)) {
          results.push({
            orderId: o.id,
            result: {
              success: false,
              provider: "TOPUPGH",
              status: "PENDING",
              error: "Admin-locked on PENDING — will not auto-resend.",
            },
          });
          continue;
        }
        allowed.push(o);
      }
      candidateChunk = allowed;
      if (candidateChunk.length === 0) continue;
    }

    // TopUpGH API rejects requests with fewer than 5 orders (HTTP 400).
    // Wait in PENDING until at least 5 orders are queued instead of spamming 400s.
    if (!options.allowUnderMin && candidateChunk.length < 5) {
      const queueMsg = `Queued for TopUpGH (${candidateChunk.length}/5 orders — waiting for minimum 5 orders).`;
      await prisma.order.updateMany({
        where: {
          id: { in: candidateChunk.map((o) => o.id) },
          status: "PENDING",
          providerReference: null,
        },
        data: { provider: "TOPUPGH", failureReason: queueMsg },
      });
      for (const o of candidateChunk) {
        results.push({
          orderId: o.id,
          result: { success: true, provider: "TOPUPGH", status: "PENDING", error: queueMsg },
        });
      }
      continue;
    }
    // If more than 50 orders are queued, only auto-send full 50-order batches immediately
    // and leave the remainder in the queue until it hits 50 or the timer expires.
    if (
      !options.allowUnderMin &&
      !options.skipTimer &&
      candidateChunk.length < TOPUPGH_MAX_BATCH_SIZE &&
      !isTopUpGhBatchDue(candidateChunk, config.topupgh.dispatchDelayMinutes)
    ) {
      const queueMsg = formatTopUpGhTimerMessage(candidateChunk, config.topupgh.dispatchDelayMinutes);
      for (const o of candidateChunk) {
        results.push({
          orderId: o.id,
          result: { success: true, provider: "TOPUPGH", status: "PENDING", error: queueMsg },
        });
      }
      continue;
    }
    const candidateIds = candidateChunk.map((o) => o.id);
    const lockRef = `TOPUPGH_LOCK:${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;

    // Atomically claim orders BEFORE calling TopUpGH so concurrent requests
    // (or multiple PM2 workers) can never double-send the same order.
    const claim = await prisma.order.updateMany({
      where: {
        id: { in: candidateIds },
        status: "PENDING",
        isSandbox: false,
        providerReference: null,
      },
      data: {
        provider: "TOPUPGH",
        providerReference: lockRef,
      },
    });

    if (claim.count === 0) {
      for (const o of candidateChunk) {
        results.push({
          orderId: o.id,
          result: {
            success: true,
            provider: "TOPUPGH",
            status: "PROCESSING",
            error: "Order already claimed or dispatched by another request.",
          },
        });
      }
      continue;
    }

    const chunk = await prisma.order.findMany({
      where: { providerReference: lockRef },
      select: {
        id: true,
        network: true,
        phoneNumber: true,
        gbAmount: true,
        status: true,
        createdAt: true,
      },
      orderBy: { createdAt: "asc" },
    });

    // Wait-timer mode: no minimum order count gate. Once the timer elapses, send whatever is queued.
    if (!options.allowUnderMin && !options.skipTimer && !isTopUpGhBatchDue(chunk, config.topupgh.dispatchDelayMinutes)) {
      const queueMsg = formatTopUpGhTimerMessage(chunk, config.topupgh.dispatchDelayMinutes);
      await prisma.order.updateMany({
        where: { providerReference: lockRef },
        data: { providerReference: null, failureReason: queueMsg },
      });
      for (const o of chunk) {
        results.push({
          orderId: o.id,
          result: {
            success: true,
            provider: "TOPUPGH",
            status: "PENDING",
            error: queueMsg,
          },
        });
      }
      continue;
    }

    const payload = chunk.map((o) => ({
      _beneficiary_number: normalizeGhanaPhoneNumber(o.phoneNumber),
      network: normalizeTopUpGhNetwork(o.network),
      _data_size: Number(o.gbAmount),
    }));

    const startTime = Date.now();
    try {
      const res = await client.createOrders(payload);
      const durationMs = Date.now() - startTime;
      const providerOrderId = String(res.order_id);
      const providerRef = `TOPUPGH:${providerOrderId}`;

      // Identify any phone numbers TopUpGH skipped/rejected inside an otherwise successful batch
      const skippedPhones = new Set<string>();
      const rawSkipped = Array.isArray((res as any)?.skipped_items) ? (res as any).skipped_items : [];
      for (const s of rawSkipped) {
        const rawPhone = s?.phone || s?.item?._beneficiary_number || "";
        const norm = normalizeGhanaPhoneNumber(String(rawPhone));
        if (norm) skippedPhones.add(norm);
      }

      if (skippedPhones.size > 0) {
        await prisma.blockedMtnNumber
          .createMany({
            data: Array.from(skippedPhones).map((num) => ({
              number: num,
              normalizedNumber: num,
              status: "UNVERIFIED",
              firstSeenAt: new Date(),
              lastSeenAt: new Date(),
              orderCount: 0,
            })),
            skipDuplicates: true,
          })
          .catch((err) => {
            console.error("Failed to record skipped TopUpGH numbers in BlockedMtnNumber:", err);
          });
      }

      // Any MTN number accepted by TopUpGH in this batch is proven verified:
      // promote it to AcceptedMtnNumber and clear any pending/blocked entries.
      const acceptedMtnPhones = Array.from(
        new Set(
          chunk
            .filter((o) => o.network.toUpperCase() === "MTN")
            .map((o) => normalizeGhanaPhoneNumber(o.phoneNumber))
            .filter((norm) => norm && !skippedPhones.has(norm))
        )
      );
      if (acceptedMtnPhones.length > 0) {
        const verifiedNow = new Date();
        await Promise.allSettled([
          prisma.acceptedMtnNumber.createMany({
            data: acceptedMtnPhones.map((num) => ({
              number: num,
              normalizedNumber: num,
              source: "TOPUPGH_API",
              verifiedBy: "GH Connect verified by GH Connect",
              verifiedAt: verifiedNow,
            })),
            skipDuplicates: true,
          }),
          prisma.blockedMtnNumber.updateMany({
            where: {
              normalizedNumber: { in: acceptedMtnPhones },
              status: { not: "ACCEPTED" },
            },
            data: { status: "ACCEPTED" },
          }),
          prisma.mtnVerificationRequest.updateMany({
            where: {
              normalizedNumber: { in: acceptedMtnPhones },
              status: { in: ["SUBMITTED", "PROCESSING"] },
            },
            data: {
              status: "VERIFIED",
              verifiedAt: verifiedNow,
              processedAt: verifiedNow,
            },
          }),
        ]);
      }

      for (const o of chunk) {
        const normPhone = normalizeGhanaPhoneNumber(o.phoneNumber);
        const wasSkipped = skippedPhones.has(normPhone);

        if (wasSkipped) {
          // Rejected by provider (e.g. unverified / not allowed) — mark AWAITING_VERIFICATION
          await prisma.order.update({
            where: { id: o.id },
            data: {
              provider: "TOPUPGH",
              providerReference: null,
              failureReason: "Awaiting Verification",
            },
          });

          await recordOrderApiLog({
            orderId: o.id,
            provider: "TOPUPGH",
            action: "SUBMIT_ORDER",
            endpoint: `${config.topupgh.baseUrl || DEFAULT_TOPUPGH_BASE_URL}/orders/create`,
            method: "POST",
            requestPayload: { orders: payload },
            responsePayload: res,
            statusCode: 400,
            success: false,
            errorMessage: "Skipped by TopUpGH (unverified/not allowed)",
            durationMs,
          });

          if (o.status === "PENDING") {
            await changeOrderStatus(
              o.id,
              "AWAITING_VERIFICATION",
              "Awaiting Verification",
              { id: "system", label: "TopUpGH Gateway" },
              { force: true }
            );
          }

          results.push({
            orderId: o.id,
            result: {
              success: false,
              provider: "TOPUPGH",
              status: "AWAITING_VERIFICATION",
              error: "Awaiting Verification",
            },
          });
          continue;
        }

        // Preserve existing Paystack/portal externalReference (e.g. BUY-*) for settlement idempotency.
        const existingExt = await prisma.order.findUnique({
          where: { id: o.id },
          select: { externalReference: true },
        });
        await prisma.order.update({
          where: { id: o.id },
          data: {
            provider: "TOPUPGH",
            providerReference: providerRef,
            ...(existingExt?.externalReference ? {} : { externalReference: providerOrderId }),
            failureReason: null,
          },
        });

        await recordOrderApiLog({
          orderId: o.id,
          provider: "TOPUPGH",
          action: "SUBMIT_ORDER",
          endpoint: `${config.topupgh.baseUrl || DEFAULT_TOPUPGH_BASE_URL}/orders/create`,
          method: "POST",
          requestPayload: { orders: payload },
          responsePayload: res,
          statusCode: 200,
          success: true,
          providerReference: providerRef,
          durationMs,
        });

        if (o.status === "PENDING") {
          await changeOrderStatus(
            o.id,
            "PROCESSING",
            `Dispatched to TopUpGH (Order #${providerOrderId}, batch of ${chunk.length})`,
            { id: "system", label: "TopUpGH Gateway" },
            { force: true }
          );
        }

        results.push({
          orderId: o.id,
          result: {
            success: true,
            provider: "TOPUPGH",
            providerReference: providerRef,
            status: "PROCESSING",
            price: res.total_amount,
            raw: res,
          },
        });
      }
    } catch (err: any) {
      const durationMs = Date.now() - startTime;
      const statusCode: number | undefined = typeof err?.status === "number" ? err.status : undefined;
      const definiteRejection = isTopUpGhDefiniteRejection(statusCode);
      const rawResp = err?.rawResponse;

      // Detect TopUpGH skipped/rejected items (e.g. "No valid items could be processed")
      const rawSkipped = Array.isArray(rawResp?.skipped_items) ? rawResp.skipped_items : [];
      const skippedPhones = new Set<string>();
      for (const s of rawSkipped) {
        const rawPhone = s?.phone || s?.item?._beneficiary_number || "";
        const norm = normalizeGhanaPhoneNumber(String(rawPhone));
        if (norm) skippedPhones.add(norm);
      }

      if (skippedPhones.size > 0) {
        await prisma.blockedMtnNumber
          .createMany({
            data: Array.from(skippedPhones).map((num) => ({
              number: num,
              normalizedNumber: num,
              status: "UNVERIFIED",
              firstSeenAt: new Date(),
              lastSeenAt: new Date(),
              orderCount: 0,
            })),
            skipDuplicates: true,
          })
          .catch((err) => {
            console.error("Failed to record skipped TopUpGH numbers in BlockedMtnNumber:", err);
          });
      }

      // Any MTN number accepted by TopUpGH in this batch is proven verified:
      // promote it to AcceptedMtnNumber and clear any pending/blocked entries.
      const acceptedMtnPhones = Array.from(
        new Set(
          chunk
            .filter((o) => o.network.toUpperCase() === "MTN")
            .map((o) => normalizeGhanaPhoneNumber(o.phoneNumber))
            .filter((norm) => norm && !skippedPhones.has(norm))
        )
      );
      if (acceptedMtnPhones.length > 0) {
        const verifiedNow = new Date();
        await Promise.allSettled([
          prisma.acceptedMtnNumber.createMany({
            data: acceptedMtnPhones.map((num) => ({
              number: num,
              normalizedNumber: num,
              source: "TOPUPGH_API",
              verifiedBy: "GH Connect verified by GH Connect",
              verifiedAt: verifiedNow,
            })),
            skipDuplicates: true,
          }),
          prisma.blockedMtnNumber.updateMany({
            where: {
              normalizedNumber: { in: acceptedMtnPhones },
              status: { not: "ACCEPTED" },
            },
            data: { status: "ACCEPTED" },
          }),
          prisma.mtnVerificationRequest.updateMany({
            where: {
              normalizedNumber: { in: acceptedMtnPhones },
              status: { in: ["SUBMITTED", "PROCESSING"] },
            },
            data: {
              status: "VERIFIED",
              verifiedAt: verifiedNow,
              processedAt: verifiedNow,
            },
          }),
        ]);
      }

      const rawMsg = String(err?.message || "TopUpGH batch dispatch failed");
      const isNoValidItems =
        skippedPhones.size > 0 || rawMsg.toLowerCase().includes("no valid items");

      const baseErrMsg = isNoValidItems
        ? skippedPhones.size > 0
          ? "Awaiting Verification"
          : "Order not sent — provider unavailable or no valid packages"
        : sanitizeCustomerFacingText(rawMsg) || "Order not sent — provider error";

      const errMsg = definiteRejection
        ? baseErrMsg
        : `Dispatch outcome uncertain (${baseErrMsg}). Locked to prevent double-sending — verify in TopUpGH before retrying.`;

      const checkRef = `TOPUPGH_CHECK:${Date.now()}`;

      for (const o of chunk) {
        const normPhone = normalizeGhanaPhoneNumber(o.phoneNumber);
        // Only mark AWAITING_VERIFICATION when the provider explicitly returned
        // this specific phone number in `skipped_items`. When `skipped_items` is
        // empty (e.g. API paused, monthly limit reached, insufficient balance,
        // or no packages available), leave the order cleanly on PENDING.
        const shouldMarkAwaiting = skippedPhones.has(normPhone);

        await recordOrderApiLog({
          orderId: o.id,
          provider: "TOPUPGH",
          action: "SUBMIT_ORDER",
          endpoint: `${config.topupgh.baseUrl || DEFAULT_TOPUPGH_BASE_URL}/orders/create`,
          method: "POST",
          requestPayload: { orders: payload },
          responsePayload: rawResp || { error: rawMsg },
          statusCode: statusCode || 500,
          success: false,
          errorMessage: rawMsg,
          durationMs,
        });

        // Only release the lock if TopUpGH explicitly rejected BEFORE processing (e.g. 429, 400, 401, 403, 422).
        // On timeouts / 5xx / network drops, keep locked so we never double-charge!
        await prisma.order.updateMany({
          where: { id: o.id, providerReference: lockRef },
          data: {
            providerReference: definiteRejection ? null : checkRef,
            failureReason: shouldMarkAwaiting ? "Awaiting Verification" : errMsg,
          },
        });

        if (shouldMarkAwaiting && o.status === "PENDING") {
          await changeOrderStatus(
            o.id,
            "AWAITING_VERIFICATION",
            "Awaiting Verification",
            { id: "system", label: "TopUpGH Gateway" },
            { force: true }
          );
        }

        results.push({
          orderId: o.id,
          result: {
            success: false,
            provider: "TOPUPGH",
            status: shouldMarkAwaiting ? "AWAITING_VERIFICATION" : undefined,
            error: shouldMarkAwaiting ? "Awaiting Verification" : errMsg,
          },
        });
      }
    }
  }

  return results;
}

/**
 * Bulk dispatch a list of order IDs according to network routing.
 * Groups TOPUPGH orders into true bulk requests (min 5, max 300 per request).
 */
export async function dispatchOrdersBatch(orderIds: number[]): Promise<{
  total: number;
  dispatched: number;
  failed: number;
  skippedManual: number;
  results: Array<{ orderId: number; result: ProviderDispatchResult }>;
}> {
  let dispatched = 0;
  let failed = 0;
  let skippedManual = 0;
  const results: Array<{ orderId: number; result: ProviderDispatchResult }> = [];

  const config = await getProviderRoutingConfig();
  if (!config.enabled) {
    for (const id of orderIds) {
      skippedManual += 1;
      results.push({
        orderId: id,
        result: { success: true, provider: "MANUAL", error: "Provider routing is disabled." },
      });
    }
    return { total: orderIds.length, dispatched, failed, skippedManual, results };
  }

  const orders = await prisma.order.findMany({
    where: { id: { in: orderIds }, status: "PENDING", isSandbox: false, providerReference: null },
    include: { dataPackage: true },
    orderBy: { createdAt: "asc" },
  });

  const topupghOrders: typeof orders = [];
  const otherOrderIds: number[] = [];

  for (const o of orders) {
    const provider = await getProviderForNetwork(
      o.network,
      o.dataPackage?.name || o.dataPackage?.description
    );
    if (provider === "TOPUPGH") {
      topupghOrders.push(o);
    } else if (provider === "MANUAL") {
      skippedManual += 1;
      results.push({
        orderId: o.id,
        result: { success: true, provider: "MANUAL", status: "PENDING" },
      });
    } else {
      otherOrderIds.push(o.id);
    }
  }

  // Handle TOPUPGH orders as a real bulk batch (combining with already-queued pending orders if < 5)
  if (topupghOrders.length > 0) {
    if (!config.topupgh.enabled || !config.topupgh.apiKey || !config.topupgh.apiSecret) {
      for (const o of topupghOrders) {
        failed += 1;
        results.push({
          orderId: o.id,
          result: {
            success: false,
            provider: "TOPUPGH",
            error: "TopUpGH integration is disabled or missing API key/secret in settings.",
          },
        });
      }
    } else {
      // Combine with any other queued PENDING TopUpGH orders
      const combined = [...topupghOrders];
      const seen = new Set(combined.map((o) => o.id));
      const extraPending = await prisma.order.findMany({
        where: {
          status: "PENDING",
          isSandbox: false,
          providerReference: null,
          id: { notIn: Array.from(seen) },
        },
        include: { dataPackage: true },
        orderBy: { createdAt: "asc" },
        take: 300,
      });
      for (const cand of extraPending) {
        const p = await getProviderForNetwork(
          cand.network,
          cand.dataPackage?.name || cand.dataPackage?.description
        );
        if (p === "TOPUPGH") combined.push(cand);
      }

      if (!isTopUpGhBatchDue(combined, config.topupgh.dispatchDelayMinutes)) {
        const queueMsg = formatTopUpGhTimerMessage(combined, config.topupgh.dispatchDelayMinutes);
        for (const o of topupghOrders) {
          await prisma.order.update({
            where: { id: o.id },
            data: { provider: "TOPUPGH", failureReason: queueMsg },
          });
          results.push({
            orderId: o.id,
            result: { success: true, provider: "TOPUPGH", status: "PENDING", error: queueMsg },
          });
        }
      } else {
        const batchResults = await dispatchTopUpGhOrdersGroup(combined, config, {
          allowUnderMin: false,
        });
        for (const br of batchResults) {
          results.push(br);
          if (br.result.success) dispatched += 1;
          else failed += 1;
        }
      }
    }
  }

  // Dispatch remaining orders (Tskconnect, etc.) individually
  for (const id of otherOrderIds) {
    try {
      const result = await dispatchOrder(id);
      results.push({ orderId: id, result });
      if (result.provider === "MANUAL") {
        skippedManual += 1;
      } else if (result.success) {
        dispatched += 1;
      } else {
        failed += 1;
      }
    } catch (err: any) {
      failed += 1;
      results.push({
        orderId: id,
        result: { success: false, provider: "MANUAL", error: err?.message || "Internal error" },
      });
    }
  }

  return {
    total: orderIds.length,
    dispatched,
    failed,
    skippedManual,
    results,
  };
}

/**
 * Checks all queued PENDING TopUpGH orders and dispatches them in one bulk batch
 * once the oldest queued order has waited at least `dispatchDelayMinutes`.
 */
export async function flushDueTopUpGhOrders(options: { force?: boolean } = {}): Promise<{
  flushed: boolean;
  count: number;
  dispatched: number;
  failed: number;
  nextDispatchAt?: string | null;
  message?: string;
}> {
  const config = await getProviderRoutingConfig();
  if (!config.enabled || !isTopUpGhActive(config.topupgh)) {
    return { flushed: false, count: 0, dispatched: 0, failed: 0, message: "TopUpGH routing is not active." };
  }

  const candidates = await prisma.order.findMany({
    where: {
      status: "PENDING",
      isSandbox: false,
      providerReference: null,
    },
    include: { dataPackage: true },
    orderBy: { createdAt: "asc" },
    take: 300,
  });

  const queued: typeof candidates = [];
  for (const c of candidates) {
    // Never auto-queue orders held after provider failure, locked by an admin,
    // or owned by the TSK Unverified -> TopUpGH Fallback Queue.
    if (isProviderFailedHeld(c.failureReason)) continue;
    if (isTskUnverifiedQueued(c.failureReason)) continue;
    if (await isOrderAdminLocked(c.id)) continue;

    const p = await getProviderForNetwork(
      c.network,
      c.dataPackage?.name || c.dataPackage?.description
    );
    if (p === "TOPUPGH") queued.push(c);
  }

  if (queued.length === 0) {
    return { flushed: false, count: 0, dispatched: 0, failed: 0, message: "No orders in TopUpGH queue." };
  }

  const delayMinutes = config.topupgh.dispatchDelayMinutes;
  if (!options.force && !isTopUpGhBatchDue(queued, delayMinutes)) {
    const oldestMs = getTopUpGhOldestOrderTime(queued);
    const nextDispatchAt = new Date(oldestMs + delayMinutes * 60_000).toISOString();
    return {
      flushed: false,
      count: queued.length,
      dispatched: 0,
      failed: 0,
      nextDispatchAt,
      message: formatTopUpGhTimerMessage(queued, delayMinutes),
    };
  }

  // Cooldown guard: if a recent automated TopUpGH submit failed (e.g. 429 or insufficient balance),
  // wait 60s before retrying so the 12s background worker never hammers the provider API.
  if (!options.force) {
    const recentFailure = await prisma.orderApiLog.findFirst({
      where: {
        provider: "TOPUPGH",
        action: "SUBMIT_ORDER",
        success: false,
        createdAt: { gte: new Date(Date.now() - 60_000) },
      },
      orderBy: { createdAt: "desc" },
      select: { errorMessage: true, createdAt: true },
    });
    if (recentFailure) {
      return {
        flushed: false,
        count: queued.length,
        dispatched: 0,
        failed: 0,
        message: `Cooldown active after recent error: ${recentFailure.errorMessage || "dispatch failed"}`,
      };
    }
  }

  const res = await dispatchTopUpGhOrdersGroup(queued, config, { allowUnderMin: Boolean(options.force) });
  let dispatched = 0;
  let failed = 0;
  for (const r of res) {
    if (r.result.success) dispatched += 1;
    else failed += 1;
  }

  return { flushed: true, count: queued.length, dispatched, failed };
}

/**
 * Flushes orders rejected by TSK as unverified and queued in the
 * TSK Unverified -> TopUpGH Fallback Queue as soon as there are >= 5 orders
 * (or immediately when force=true is requested by an admin).
 *
 * Duplicate-order safety:
 * 1. Normal dispatchOrder() & flushDueTopUpGhOrders() skip [TSK_UNVERIFIED_QUEUE] orders.
 * 2. A DB-level lock inside dispatchTopUpGhOrdersGroup() atomically claims rows
 *    with providerReference = TOPUPGH_LOCK:<...> where providerReference IS NULL.
 */
export async function flushTskUnverifiedFallbackQueue(
  options: { force?: boolean; trigger?: string } = {}
): Promise<{
  flushed: boolean;
  count: number;
  threshold: number;
  dispatched: number;
  failed: number;
  message?: string;
}> {
  const threshold = TSK_UNVERIFIED_QUEUE_THRESHOLD;

  if (!options.force && options.trigger !== "admin_flush") {
    const autoQueueEnabled = await isTskUnverifiedAutoQueueEnabled();
    if (!autoQueueEnabled) {
      return {
        flushed: false,
        count: 0,
        threshold,
        dispatched: 0,
        failed: 0,
        message: "TSK Unverified auto-forward to TopUpGH is currently turned OFF by admin.",
      };
    }
  }

  const config = await getProviderRoutingConfig();

  if (!config.topupgh.enabled || !config.topupgh.apiKey || !config.topupgh.apiSecret) {
    return {
      flushed: false,
      count: 0,
      threshold,
      dispatched: 0,
      failed: 0,
      message: "TopUpGH API is currently disabled/paused — orders remain safely queued on PENDING.",
    };
  }

  const candidates = await prisma.order.findMany({
    where: {
      status: "PENDING",
      isSandbox: false,
      providerReference: null,
      failureReason: { startsWith: TSK_UNVERIFIED_QUEUE_TAG },
    },
    include: { dataPackage: true },
    orderBy: { createdAt: "asc" },
    take: 300,
  });

  const queued: typeof candidates = [];
  for (const c of candidates) {
    if (await isOrderAdminLocked(c.id)) continue;
    queued.push(c);
  }

  if (queued.length === 0) {
    return {
      flushed: false,
      count: 0,
      threshold,
      dispatched: 0,
      failed: 0,
      message: "No orders in the TSK Unverified fallback queue.",
    };
  }

  if (!options.force && queued.length < threshold) {
    return {
      flushed: false,
      count: queued.length,
      threshold,
      dispatched: 0,
      failed: 0,
      message: `Waiting for ${threshold} orders (${queued.length}/${threshold} currently queued).`,
    };
  }

  // Cooldown guard so automated retries never spam TopUpGH on transient errors
  if (!options.force) {
    const recentFailure = await prisma.orderApiLog.findFirst({
      where: {
        provider: "TOPUPGH",
        action: "SUBMIT_ORDER",
        success: false,
        createdAt: { gte: new Date(Date.now() - 60_000) },
      },
      orderBy: { createdAt: "desc" },
      select: { errorMessage: true },
    });
    if (recentFailure) {
      return {
        flushed: false,
        count: queued.length,
        threshold,
        dispatched: 0,
        failed: 0,
        message: `Cooldown active after recent TopUpGH error: ${recentFailure.errorMessage || "dispatch failed"}`,
      };
    }
  }

  const res = await dispatchTopUpGhOrdersGroup(queued, config, {
    allowUnderMin: Boolean(options.force),
    skipTimer: true,
  });

  let dispatched = 0;
  let failed = 0;
  for (const r of res) {
    if (
      r.result.success &&
      r.result.status !== "PENDING" &&
      !r.result.error?.includes("already claimed")
    ) {
      dispatched += 1;
    } else if (!r.result.success) {
      failed += 1;
    }
  }

  return {
    flushed: true,
    count: queued.length,
    threshold,
    dispatched,
    failed,
    message:
      failed > 0
        ? `Dispatched ${dispatched}, failed/held ${failed} (trigger: ${options.trigger || "auto"}).`
        : `Dispatched ${dispatched} order(s) to TopUpGH (trigger: ${options.trigger || "auto"}).`,
  };
}

/**
 * Polls GET /orders/{order_id}/delivery-status for all PROCESSING TopUpGH orders
 * (grouped by providerReference so 1 API call checks an entire batch of up to 50 orders).
 */
/**
 * Flags an order as provider-failed without auto-refunding or reversing commissions.
 * Moves the order to PENDING so admins can review it manually with a clear tag.
 */
async function flagProviderFailedPending(
  orderId: number,
  detail: string,
  actorLabel: string
): Promise<void> {
  // Never overwrite an order whose status was manually set by an admin.
  if (await isOrderAdminLocked(orderId)) {
    return;
  }

  const note = `[Provider Failed] ${detail}`;
  await prisma.$transaction([
    prisma.order.update({
      where: { id: orderId },
      data: {
        status: "PENDING",
        failureReason: note,
      },
    }),
    prisma.orderStatusHistory.create({
      data: {
        orderId,
        status: "PENDING",
        changedBy: actorLabel,
        note,
      },
    }),
  ]);
}

export async function syncProcessingTopUpGhOrders(): Promise<{
  checkedBatches: number;
  updated: number;
  errors: number;
}> {
  const config = await getProviderRoutingConfig();
  if (!config.enabled || !isTopUpGhActive(config.topupgh)) {
    return { checkedBatches: 0, updated: 0, errors: 0 };
  }

  const inFlight = await prisma.order.findMany({
    where: {
      provider: "TOPUPGH",
      status: "PROCESSING",
      providerReference: { startsWith: "TOPUPGH:" },
    },
    select: { id: true, phoneNumber: true, status: true, providerReference: true },
    orderBy: { createdAt: "asc" },
    take: 300,
  });

  if (inFlight.length === 0) {
    return { checkedBatches: 0, updated: 0, errors: 0 };
  }

  const groups = new Map<string, typeof inFlight>();
  for (const o of inFlight) {
    const rawId = (o.providerReference || "").replace(/^TOPUPGH:/, "").trim();
    if (!rawId || !/^\d+$/.test(rawId)) continue;
    const list = groups.get(rawId) || [];
    list.push(o);
    groups.set(rawId, list);
  }

  const client = new TopUpGhClient(config.topupgh);
  let checkedBatches = 0;
  let updated = 0;
  let errors = 0;

  for (const [providerOrderId, orders] of groups.entries()) {
    checkedBatches += 1;
    try {
      const res: any = await client.getOrderDeliveryStatus(providerOrderId);
      const orderObj = res?.order || res?.delivery_status || {};
      const items: Array<{
        beneficiary_number?: string;
        _beneficiary_number?: string;
        final_status?: string;
        delivery_status?: string;
        status?: string;
      }> = Array.isArray(orderObj.items) ? orderObj.items : [];

      for (const o of orders) {
        const norm = normalizeGhanaPhoneNumber(o.phoneNumber);
        const match = items.find(
          (it) => normalizeGhanaPhoneNumber(it.beneficiary_number || it._beneficiary_number || "") === norm
        );
        const rawStatus =
          match?.final_status || match?.delivery_status || match?.status || orderObj.status || "";
        const mapped = mapTopUpGhStatus(rawStatus);

        if (mapped === "FAILED") {
          await flagProviderFailedPending(
            o.id,
            `Synced from TopUpGH (#${providerOrderId}): ${rawStatus}`,
            "TopUpGH Status Sync"
          );
          updated += 1;
        } else if (mapped !== o.status && ["SUCCESS", "CANCELLED", "REFUNDED"].includes(mapped)) {
          await changeOrderStatus(
            o.id,
            mapped,
            `Synced from TopUpGH (#${providerOrderId}): ${rawStatus}`,
            { id: "system", label: "TopUpGH Status Sync" },
            { force: true }
          );
          updated += 1;
        }
      }
    } catch {
      errors += 1;
    }
  }

  return { checkedBatches, updated, errors };
}

function mapGenericProviderStatus(raw: string): "SUCCESS" | "FAILED" | "CANCELLED" | "REFUNDED" | "PROCESSING" | "PENDING" {
  const s = (raw || "").toLowerCase().trim();
  if (["delivered", "success", "successful", "completed", "complete", "done", "sent"].some((k) => s.includes(k))) {
    return "SUCCESS";
  }
  if (["refund"].some((k) => s.includes(k))) return "REFUNDED";
  if (["cancel"].some((k) => s.includes(k))) return "CANCELLED";
  if (["fail", "reject", "error", "reversed", "invalid"].some((k) => s.includes(k))) return "FAILED";
  if (["process", "submit", "queue", "progress", "placed", "accepted"].some((k) => s.includes(k))) return "PROCESSING";
  return "PENDING";
}

export async function syncBigwindataOrder(
  orderIdOrRecord: any,
  actorLabel = "BigWin Data Poller",
  _options: any = {}
): Promise<{ changed: boolean; status?: string; error?: string }> {
  try {
    const order = typeof orderIdOrRecord === "object" && orderIdOrRecord?.id
      ? orderIdOrRecord
      : await prisma.order.findUnique({ where: { id: Number(orderIdOrRecord) } });
    if (!order || !order.providerReference) return { changed: false };

    const config = await getProviderRoutingConfig();
    if (!config.bigwindata.enabled || !config.bigwindata.apiKey) return { changed: false };

    const client = new BigwindataClient(config.bigwindata);
    const statusRes = await client.getOrderStatus(order.providerReference);
    const mapped = mapGenericProviderStatus(statusRes.status);

    if (mapped === "FAILED") {
      if (isProviderFailedHeld(order.failureReason)) {
        return { changed: false, status: "PENDING" };
      }
      await flagProviderFailedPending(
        order.id,
        `Synced from BigWin Data (${statusRes.reference}): ${statusRes.status}`,
        actorLabel
      );
      return { changed: true, status: "PENDING" };
    }
    if (mapped === "PROCESSING" && (order.status === "PENDING" || isProviderFailedHeld(order.failureReason))) {
      await prisma.order.update({
        where: { id: order.id },
        data: { failureReason: null },
      });
      await changeOrderStatus(
        order.id,
        "PROCESSING",
        `Synced from BigWin Data (${statusRes.reference}): ${statusRes.status}`,
        { id: "system", label: actorLabel },
        { force: true }
      );
      return { changed: true, status: "PROCESSING" };
    }
    if (mapped !== order.status && ["SUCCESS", "CANCELLED", "REFUNDED"].includes(mapped)) {
      await prisma.order.update({
        where: { id: order.id },
        data: { failureReason: null },
      });
      await changeOrderStatus(
        order.id,
        mapped,
        `Synced from BigWin Data (${statusRes.reference}): ${statusRes.status}`,
        { id: "system", label: actorLabel },
        { force: true }
      );
      return { changed: true, status: mapped };
    }
    return { changed: false, status: mapped };
  } catch (err: any) {
    return { changed: false, error: err?.message || "BigWin Data status sync failed" };
  }
}

export async function syncGhconnectOrder(
  orderIdOrRecord: any,
  actorLabel = "GHConnect Poller",
  _options: any = {}
): Promise<{ changed: boolean; status?: string; error?: string }> {
  try {
    const order = typeof orderIdOrRecord === "object" && orderIdOrRecord?.id
      ? orderIdOrRecord
      : await prisma.order.findUnique({ where: { id: Number(orderIdOrRecord) } });
    if (!order || !order.providerReference) return { changed: false };

    const config = await getProviderRoutingConfig();
    if (!config.ghconnect.enabled || !config.ghconnect.apiKey) return { changed: false };

    const client = new GhconnectClient(config.ghconnect);
    const statusRes = await client.checkOrderStatus(order.providerReference);
    const mapped = mapGenericProviderStatus(statusRes.status || "");

    if (mapped === "FAILED") {
      await flagProviderFailedPending(
        order.id,
        `Synced from GHConnect (${statusRes.reference}): ${statusRes.status}`,
        actorLabel
      );
      return { changed: true, status: "PENDING" };
    }
    if (mapped !== order.status && ["SUCCESS", "CANCELLED", "REFUNDED"].includes(mapped)) {
      await changeOrderStatus(
        order.id,
        mapped,
        `Synced from GHConnect (${statusRes.reference}): ${statusRes.status}`,
        { id: "system", label: actorLabel },
        { force: true }
      );
      return { changed: true, status: mapped };
    }
    return { changed: false, status: mapped };
  } catch (err: any) {
    return { changed: false, error: err?.message || "GHConnect status sync failed" };
  }
}

export async function syncBigwinTelecelOrder(
  orderIdOrRecord: any,
  actorLabel = "BigWin Portal Poller",
  _options: any = {}
): Promise<{ changed: boolean; status?: string; error?: string }> {
  try {
    const order = typeof orderIdOrRecord === "object" && orderIdOrRecord?.id
      ? orderIdOrRecord
      : await prisma.order.findUnique({ where: { id: Number(orderIdOrRecord) } });
    if (!order || !order.providerReference) return { changed: false };

    const config = await getProviderRoutingConfig();
    if (!config.bigwinTelecel.enabled || !config.bigwinTelecel.apiKey) return { changed: false };

    const refClean = String(order.providerReference).replace(/^(BIGWIN_TELECEL|BWTELECEL):/i, "").trim();
    const client = new BigwinTelecelClient(config.bigwinTelecel);
    const statusRes = await client.getOrderStatus(
      refClean.startsWith("BWT-") ? { reference: refClean } : { transactionId: refClean }
    );
    const mapped = mapGenericProviderStatus(statusRes.status || "");

    if (mapped === "FAILED") {
      await flagProviderFailedPending(
        order.id,
        `Synced from BigWin Portal (${refClean}): ${statusRes.status}`,
        actorLabel
      );
      return { changed: true, status: "PENDING" };
    }
    if (mapped !== order.status && ["SUCCESS", "CANCELLED", "REFUNDED"].includes(mapped)) {
      await changeOrderStatus(
        order.id,
        mapped,
        `Synced from BigWin Portal (${refClean}): ${statusRes.status}`,
        { id: "system", label: actorLabel },
        { force: true }
      );
      return { changed: true, status: mapped };
    }
    return { changed: false, status: mapped };
  } catch (err: any) {
    return { changed: false, error: err?.message || "BigWin Portal status sync failed" };
  }
}

export async function syncProcessingGhconnectOrders(limit = 50): Promise<{ checked: number; updated: number; errors: number }> {
  const orders = await prisma.order.findMany({
    where: { status: { in: ["PENDING", "PROCESSING"] }, providerReference: { startsWith: "GHCONNECT:" } },
    orderBy: { updatedAt: "asc" },
    take: limit,
  });
  let updated = 0;
  let errors = 0;
  for (const o of orders) {
    const res = await syncGhconnectOrder(o, "GHConnect Background Poller");
    if (res.changed) updated++;
    if (res.error) errors++;
  }
  return { checked: orders.length, updated, errors };
}

export async function syncProcessingBigwindataOrders(limit = 100): Promise<{ checked: number; updated: number; errors: number }> {
  const orders = await prisma.order.findMany({
    where: {
      status: { in: ["PENDING", "PROCESSING"] },
      OR: [
        { providerReference: { startsWith: "BIGWINDATA:" } },
        { providerReference: { startsWith: "BIGWIN:" } },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  if (orders.length === 0) return { checked: 0, updated: 0, errors: 0 };

  const config = await getProviderRoutingConfig();
  if (!config.bigwindata.enabled || !config.bigwindata.apiKey) {
    return { checked: 0, updated: 0, errors: 0 };
  }

  // Fetch up to 100 recent orders in ONE single API call to avoid HTTP 429 rate limits!
  const baseUrl = (config.bigwindata.baseUrl || DEFAULT_BIGWINDATA_BASE_URL).replace(/\/+$/, "");
  let remoteOrders: Array<{ id?: number | string; reference?: string; status?: string }> = [];
  try {
    const res = await fetch(`${baseUrl}/orders?limit=100`, {
      headers: {
        Authorization: `Bearer ${config.bigwindata.apiKey}`,
        "X-API-Key": config.bigwindata.apiKey,
        Accept: "application/json",
      },
      cache: "no-store",
    });
    if (!res.ok) {
      return { checked: orders.length, updated: 0, errors: 1 };
    }
    const json = await res.json().catch(() => null);
    if (json?.status === "success" && Array.isArray(json?.data?.orders)) {
      remoteOrders = json.data.orders;
    }
  } catch {
    return { checked: orders.length, updated: 0, errors: 1 };
  }

  const byRef = new Map<string, string>();
  const byId = new Map<string, string>();
  for (const r of remoteOrders) {
    if (r.reference && r.status) byRef.set(String(r.reference).trim(), String(r.status));
    if (r.id !== undefined && r.status) byId.set(String(r.id).trim(), String(r.status));
  }

  let updated = 0;
  for (const o of orders) {
    const cleanRef = String(o.providerReference || "").replace(/^(BIGWIN|BIGWINDATA):/i, "").trim();
    const rawStatus = byRef.get(cleanRef) || byId.get(cleanRef);
    if (!rawStatus) continue;

    const mapped = mapGenericProviderStatus(rawStatus);
    if (mapped === "FAILED") {
      if (isProviderFailedHeld(o.failureReason)) continue;
      await flagProviderFailedPending(
        o.id,
        `Synced from BigWin Data (${cleanRef}): ${rawStatus}`,
        "BigWin Data Background Poller"
      );
      updated++;
    } else if (mapped === "PROCESSING" && (o.status === "PENDING" || isProviderFailedHeld(o.failureReason))) {
      await prisma.order.update({
        where: { id: o.id },
        data: { failureReason: null },
      });
      await changeOrderStatus(
        o.id,
        "PROCESSING",
        `Synced from BigWin Data (${cleanRef}): ${rawStatus}`,
        { id: "system", label: "BigWin Data Background Poller" },
        { force: true }
      );
      updated++;
    } else if (mapped !== o.status && ["SUCCESS", "CANCELLED", "REFUNDED"].includes(mapped)) {
      await prisma.order.update({
        where: { id: o.id },
        data: { failureReason: null },
      });
      await changeOrderStatus(
        o.id,
        mapped,
        `Synced from BigWin Data (${cleanRef}): ${rawStatus}`,
        { id: "system", label: "BigWin Data Background Poller" },
        { force: true }
      );
      updated++;
    }
  }

  return { checked: orders.length, updated, errors: 0 };
}

export async function syncProcessingBigwinTelecelOrders(limit = 50): Promise<{ checked: number; updated: number; errors: number }> {
  const orders = await prisma.order.findMany({
    where: {
      status: { in: ["PENDING", "PROCESSING"] },
      OR: [
        { providerReference: { startsWith: "BIGWIN_TELECEL:" } },
        { providerReference: { startsWith: "BWTELECEL:" } },
      ],
    },
    orderBy: { updatedAt: "asc" },
    take: limit,
  });
  let updated = 0;
  let errors = 0;
  for (const o of orders) {
    const res = await syncBigwinTelecelOrder(o, "BigWin Portal Background Poller");
    if (res.changed) updated++;
    if (res.error) errors++;
  }
  return { checked: orders.length, updated, errors };
}
