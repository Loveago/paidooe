import { prisma } from "./prisma";
import { AuthError } from "./auth";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { validateMtnOrderRecipient } from "./mtn-verification";
import { PAYSTACK_CURRENCY, getPaystackFeePercentAsync } from "./paystack";
import { verifyGatewayTransaction } from "./payment-gateway";
import { cleanDomain } from "./storefront-utils";
import { distributeAffiliateCommissions } from "./affiliate";

// ---------------------------------------------------------------------------
// Money — all storefront money is stored as integer pesewas (GHS x 100) so
// that every calculation is exact (§46). Convert at the API/UI boundary.
// ---------------------------------------------------------------------------

export function toPesewas(ghs: number): number {
  return Math.round(ghs * 100);
}

export function fromPesewas(pesewas: number): number {
  return Math.round(pesewas) / 100;
}

export function formatGhs(pesewas: number): string {
  return `GHS ${fromPesewas(pesewas).toFixed(2)}`;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const STOREFRONT_STATUSES = [
  "NOT_ENABLED",
  "PENDING",
  "ENABLED",
  "SUSPENDED",
  "REJECTED",
] as const;
export type StorefrontStatus = (typeof STOREFRONT_STATUSES)[number];

/** Statuses that grant access to the storefront owner area. */
export function isOwnedStorefrontStatus(status: string): boolean {
  return status === "ENABLED" || status === "SUSPENDED";
}

export const COMMISSION_STATES = ["PENDING", "AVAILABLE", "WITHDRAWN", "REVERSED"] as const;
export type CommissionState = (typeof COMMISSION_STATES)[number];

export const MIN_WITHDRAWAL_P = 50 * 100; // GHS 50.00 (§26)

export type PrismaTransactionClient = Prisma.TransactionClient;

/** Slugs: lowercase letters, numbers and dashes, 3-32 chars (§5). */
export function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{2,31}$/.test(slug) && !slug.includes("--");
}

export function generateStorefrontOrderCode(): string {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, "0");
  const year = String(now.getFullYear());
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let random6 = "";
  for (let i = 0; i < 6; i++) {
    random6 += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `GH-${day}-${year}-${random6}`;
}

export function storefrontOrderCode(seq: number, reference?: string | null): string {
  if (
    reference &&
    (reference.startsWith("CT-") ||
      reference.startsWith("GH-") ||
      reference.startsWith("STF-") ||
      reference.startsWith("CDI-") ||
      reference.startsWith("CF-") ||
      reference.startsWith("TSK-"))
  ) {
    return reference;
  }
  return `CT-ST-${String(seq).padStart(5, "0")}`;
}

export function withdrawalCode(seq: number): string {
  return `CT-WD-${String(seq).padStart(5, "0")}`;
}

/**
 * Generates a clean guest buyer email for Paystack transactions, e.g.:
 * guest1234@cmtshop.net
 * Prevents exposing store owner or admin personal email on public checkouts.
 */
export function generateGuestEmail(domain: string): string {
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  return `guest${randomNum}@${domain}`;
}

/**
 * Resolves the storefront domain from incoming request headers or configured environment,
 * stripping port and 'www.' prefixes, with fallback to STOREFRONT_DOMAIN.
 */
export function resolveStorefrontDomain(
  requestHeaders?: Headers | { get(name: string): string | null }
): string {
  const configuredDomain = cleanDomain(
    process.env.STOREFRONT_DOMAIN || process.env.NEXT_PUBLIC_STOREFRONT_DOMAIN,
    "localhost:3000"
  );

  const mainDomain = cleanDomain(
    process.env.MAIN_DOMAIN || process.env.NEXT_PUBLIC_MAIN_DOMAIN,
    "localhost:3000"
  );

  if (!requestHeaders) return configuredDomain;

  const forwardedHost = requestHeaders.get("x-forwarded-host");
  const hostHeader = forwardedHost
    ? forwardedHost.split(",")[0].trim()
    : requestHeaders.get("host")?.split(",")[0].trim();

  const requestHost = cleanDomain(hostHeader, "");

  if (
    !requestHost ||
    requestHost === "localhost" ||
    requestHost === "127.0.0.1" ||
    requestHost.endsWith(".local") ||
    requestHost === mainDomain
  ) {
    return configuredDomain;
  }

  return requestHost;
}

/** Reserved slugs that would collide with real routes (§5). */
export const RESERVED_SLUGS = new Set([
  "api", "admin", "dashboard", "storefront", "store", "login", "register",
  "forgot-password", "reset-password", "public", "_next", "settings",
]);

// ---------------------------------------------------------------------------
// Access gating (§1/§2) — enforced server-side, never just a hidden nav item
// ---------------------------------------------------------------------------

export async function getStorefrontForUser(userId: string) {
  return prisma.storefront.findUnique({
    where: { userId },
  });
}

export async function getEnabledStorefrontBySlug(slug: string) {
  return prisma.storefront.findUnique({ where: { slug } });
}

/**
 * Requires the signed-in user to have a storefront. Throws AuthError 404 for
 * users that never had one. SUSPENDED storefronts still get read access to
 * their orders/wallet (§6); write surfaces must check `status === "ENABLED"`.
 */
export async function requireStorefront(userId: string) {
  const storefront = await prisma.storefront.findUnique({ where: { userId } });
  if (!storefront || !isOwnedStorefrontStatus(storefront.status)) {
    throw new AuthError("You do not have storefront access", 404);
  }
  return storefront;
}

/**
 * Server-component gate for owner pages. Redirects to the apply page when the
 * user has no (or a revoked) storefront, and to the status page while an
 * application is pending or was rejected.
 */
export async function requireActiveStorefront(userId: string): Promise<
  NonNullable<Awaited<ReturnType<typeof getStorefrontForUser>>>
> {
  const storefront = await getStorefrontForUser(userId);
  if (!storefront || storefront.status === "NOT_ENABLED") {
    redirect("/dashboard/storefront/apply");
  }
  if (!isOwnedStorefrontStatus(storefront.status)) {
    redirect("/dashboard/storefront/pending");
  }
  return storefront;
}

/** Global markup bounds (§10/§34) - completely unrestricted: resellers have full freedom over retail pricing. */
export async function getMarkupBounds(): Promise<{ minMarkupP: number; maxMarkupP: number }> {
  return { minMarkupP: 0, maxMarkupP: Number.MAX_SAFE_INTEGER };
}

export async function nextStorefrontSeq(
  tx: PrismaTransactionClient,
  model: "storefrontOrder" | "storefrontWithdrawal"
): Promise<number> {
  if (model === "storefrontOrder") {
    const agg = await tx.storefrontOrder.aggregate({ _max: { seq: true } });
    return (agg._max.seq ?? 0) + 1;
  }
  const agg = await tx.storefrontWithdrawal.aggregate({ _max: { seq: true } });
  return (agg._max.seq ?? 0) + 1;
}

// ---------------------------------------------------------------------------
// Wallet — every balance movement goes through a ledger row (§23/§24).
// `applyLedgerEntry` runs inside a caller transaction; the guarded update
// (`where: { id, balance, pendingBalance }`) makes concurrent writers fail
// loudly instead of silently corrupting the audit trail.
// ---------------------------------------------------------------------------

export type LedgerType =
  | "COMMISSION"
  | "COMMISSION_RELEASE"
  | "COMMISSION_REVERSAL"
  | "WITHDRAWAL"
  | "WITHDRAWAL_REVERSAL"
  | "ADJUSTMENT";

export interface LedgerEntry {
  type: LedgerType;
  /** pesewas — positive credits, negative debits */
  amount: number;
  reference?: string;
  description?: string;
  /**
   * Optional hint for COMMISSION_REVERSAL so we drain the exact bucket that
   * currently holds this order's commission ("PENDING" for undelivered orders,
   * "BALANCE" for already-delivered orders).
   */
  sourceBucket?: "PENDING" | "BALANCE";
}

export async function applyLedgerEntry(
  tx: PrismaTransactionClient,
  walletId: string,
  entry: LedgerEntry
): Promise<void> {
  // Idempotency guard: never credit a duplicate COMMISSION for the same order reference.
  if (entry.type === "COMMISSION" && entry.reference) {
    const existingComm = await tx.storefrontWalletTransaction.findFirst({
      where: { walletId, type: "COMMISSION", reference: entry.reference },
      select: { id: true },
    });
    if (existingComm) {
      return;
    }
  }

  const wallet = await tx.storefrontWallet.findUniqueOrThrow({ where: { id: walletId } });
  const balanceBefore = wallet.balance;
  const pendingBefore = wallet.pendingBalance;
  let balanceAfter = balanceBefore;
  let pendingAfter = pendingBefore;

  switch (entry.type) {
    case "COMMISSION":
      // Payment confirmed, underlying order still in flight (§25)
      pendingAfter += entry.amount;
      break;
    case "COMMISSION_RELEASE":
      // Order completed -> pending becomes withdrawable (§25)
      pendingAfter -= entry.amount;
      balanceAfter += entry.amount;
      break;
    case "COMMISSION_REVERSAL": {
      // Scenario A (order not delivered -> commission still PENDING): drain pending first.
      // Scenario B (order already delivered -> commission in BALANCE): drain balance first.
      if (entry.sourceBucket === "PENDING") {
        const fromPending = Math.min(pendingBefore, entry.amount);
        pendingAfter = pendingBefore - fromPending;
        balanceAfter = Math.max(0, balanceBefore - (entry.amount - fromPending));
      } else if (entry.sourceBucket === "BALANCE") {
        const fromBalance = Math.min(balanceBefore, entry.amount);
        balanceAfter = balanceBefore - fromBalance;
        pendingAfter = Math.max(0, pendingBefore - (entry.amount - fromBalance));
      } else {
        const fromPending = Math.min(pendingBefore, entry.amount);
        pendingAfter = pendingBefore - fromPending;
        balanceAfter = Math.max(0, balanceBefore - (entry.amount - fromPending));
      }
      break;
    }
    case "WITHDRAWAL":
      balanceAfter += entry.amount; // negative
      break;
    case "WITHDRAWAL_REVERSAL":
      balanceAfter -= entry.amount; // positive (money comes back)
      break;
    case "ADJUSTMENT":
      balanceAfter += entry.amount;
      break;
  }

  await tx.storefrontWallet.update({
    where: { id: walletId, balance: balanceBefore, pendingBalance: pendingBefore },
    data: { balance: balanceAfter, pendingBalance: pendingAfter },
  });

  await tx.storefrontWalletTransaction.create({
    data: {
      walletId,
      type: entry.type,
      amount: entry.amount,
      balanceBefore,
      balanceAfter,
      pendingBefore,
      pendingAfter,
      reference: entry.reference,
      description: entry.description,
    },
  });
}

/**
 * Ensures a wallet exists for the user (created lazily on first use) and
 * returns it.
 */
export async function ensureWallet(userId: string) {
  return prisma.storefrontWallet.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

// ---------------------------------------------------------------------------
// Commission lifecycle (§25/§37/§38) — driven from changeOrderStatus
// ---------------------------------------------------------------------------

/**
 * Applies the commission transition for a storefront order whose underlying
 * order changed status:
 *  - SUCCESS      -> PENDING becomes AVAILABLE (money moves to balance)
 *  - FAILED/REFUNDED/CANCELLED after payment -> commission REVERSED
 * Runs in a single transaction with the StorefrontOrder row update so the
 * ledger can never drift from the order state.
 */
export async function syncCommissionForOrder(
  orderId: number,
  status: string
): Promise<void> {
  const storeOrder = await prisma.storefrontOrder.findUnique({
    where: { underlyingOrderId: orderId },
  });
  if (!storeOrder) return; // ordinary system order — nothing to do

  const releasing = status === "SUCCESS";
  // REFUNDED ("Refunded and Re-imbursed") is handled manually by admin outside the wallet/payout system —
  // do NOT auto-refund or reverse any agent/sub-agent/storefront balance or commission.
  const reversing = ["FAILED", "CANCELLED"].includes(status);

  // storefrontOrder.storefrontId -> storefront -> owner's wallet
  const storefront = await prisma.storefront.findUnique({
    where: { id: storeOrder.storefrontId },
    select: { userId: true },
  });
  if (!storefront) return;
  const walletRow = await ensureWallet(storefront.userId);

  await prisma.$transaction(async (tx) => {
    if (releasing) {
      if (storeOrder.commissionState === "PENDING") {
        await applyLedgerEntry(tx, walletRow.id, {
          type: "COMMISSION_RELEASE",
          amount: storeOrder.commission,
          reference: storefrontOrderCode(storeOrder.seq),
          description: `Order completed — commission released`,
        });
      }
      await tx.storefrontOrder.update({
        where: { id: storeOrder.id },
        data: { commissionState: "AVAILABLE", status: "COMPLETED", completedAt: new Date() },
      });
    } else if (reversing) {
      if (storeOrder.commissionState !== "REVERSED") {
        const sourceBucket: "PENDING" | "BALANCE" =
          storeOrder.commissionState === "PENDING" ? "PENDING" : "BALANCE";
        await applyLedgerEntry(tx, walletRow.id, {
          type: "COMMISSION_REVERSAL",
          amount: storeOrder.commission,
          reference: storefrontOrderCode(storeOrder.seq),
          sourceBucket,
          description: `Order ${status.toLowerCase()} — commission reversed from ${sourceBucket === "PENDING" ? "pending" : "available"} balance`,
        });
      }
      await tx.storefrontOrder.update({
        where: { id: storeOrder.id },
        data: { commissionState: "REVERSED", status },
      });
    } else if (status === "REFUNDED") {
      // Manual reimbursement: update display status only, touch NO wallet or commission balances.
      await tx.storefrontOrder.update({
        where: { id: storeOrder.id },
        data: { status: "REFUNDED" },
      });
    } else {
      // Status is PENDING or PROCESSING
      const nextStatus = status === "PROCESSING" ? "PROCESSING" : "PENDING";
      await tx.storefrontOrder.update({
        where: { id: storeOrder.id },
        data: { status: nextStatus },
      });
    }
  });
}

// ---------------------------------------------------------------------------
// Storefront checkout settlement (§29-§31) — idempotent Paystack settlement.
// References use the STF- prefix and are routed here from the webhook and the
// callback. Creating the underlying Order + StorefrontOrder is atomic, and the
// unique paymentReference makes double-settlement impossible.
// ---------------------------------------------------------------------------

export function isStorefrontReference(reference: string): boolean {
  return (
    reference.startsWith("CT-") ||
    reference.startsWith("CDI-") ||
    reference.startsWith("STF-") ||
    reference.startsWith("GH-") ||
    reference.startsWith("CF-ST-") ||
    reference.startsWith("TSK-")
  );
}

/** 10-digit local Ghanaian mobile number starting with 0 (§14). */
export function isValidBeneficiaryPhone(phone: string): boolean {
  return /^0\d{9}$/.test(phone);
}

export interface SettleStorefrontPaymentInput {
  reference: string; // STF-<storefrontOrderRowId>
  paystackAmount: number; // pesewas as reported by Paystack
  paidAt?: Date;
}

export async function settleStorefrontPayment(
  input: SettleStorefrontPaymentInput
): Promise<{ settled: boolean; alreadySettled?: boolean; orderId?: number; reason?: string }> {
  const row = await prisma.storefrontOrder.findUnique({
    where: { paymentReference: input.reference },
    include: { product: { include: { dataPackage: true } } },
  });
  if (!row) return { settled: false, reason: "unknown reference" };
  if (row.underlyingOrderId) {
    return { settled: true, alreadySettled: true, orderId: row.underlyingOrderId }; // already settled — idempotent
  }

  if (!row.sellingPrice || row.sellingPrice <= 0) {
    return { settled: false, reason: "Invalid product price" };
  }

  const currentFeePercent = await getPaystackFeePercentAsync();
  const expectedWithFee = row.sellingPrice + Math.round(row.sellingPrice * (currentFeePercent / 100));
  const legacyWithFee = row.sellingPrice + Math.round(row.sellingPrice * 0.02);
  const isAmountValid =
    Boolean(input.paystackAmount) &&
    input.paystackAmount > 0 &&
    (Math.abs(input.paystackAmount - expectedWithFee) <= 2 ||
      Math.abs(input.paystackAmount - legacyWithFee) <= 2 ||
      input.paystackAmount === row.sellingPrice);

  if (!isAmountValid) {
    return { settled: false, reason: "Invalid payment amount or amount mismatch" };
  }

  const storefront = await prisma.storefront.findUnique({
    where: { id: row.storefrontId },
    select: { userId: true },
  });
  if (!storefront) return { settled: false, reason: "storefront missing" };

  const wallet = await ensureWallet(storefront.userId);

  // Central MTN Number Verification Check (§16, §17)
  // Check verification but never block a paid order from being created for admin fulfillment
  let mtnNote: string | undefined;
  try {
    const mtnCheck = await validateMtnOrderRecipient(
      row.customerPhone,
      row.product.dataPackage.network,
      storefront.userId,
      { recordUnverified: true }
    );
    if (!mtnCheck.allowed) {
      mtnNote = mtnCheck.reason ?? "MTN recipient phone number verification required";
    }
  } catch (err) {
    console.warn("MTN check warning during storefront settlement:", err);
  }

  const txResult = await prisma.$transaction(async (tx) => {
    // Serialize concurrent settlement attempts (webhook, callback, track page, reconcile cron)
    // across all PM2 cluster workers for the same paymentReference.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`storefront_settle:${input.reference}`}))`;

    const freshRow = await tx.storefrontOrder.findUnique({
      where: { id: row.id },
      select: { underlyingOrderId: true },
    });
    if (!freshRow) {
      return { settled: false, reason: "unknown reference" };
    }
    if (freshRow.underlyingOrderId) {
      return { settled: true, alreadySettled: true, orderId: freshRow.underlyingOrderId };
    }

    // Belt-and-suspenders guard: if an Order already exists for this paymentReference,
    // relink it instead of creating a second Order.
    const existingOrder = await tx.order.findFirst({
      where: { externalReference: row.paymentReference, source: "STOREFRONT" },
      select: { id: true },
    });
    if (existingOrder) {
      await tx.storefrontOrder.updateMany({
        where: { id: row.id, underlyingOrderId: null },
        data: {
          status: "PENDING",
          underlyingOrderId: existingOrder.id,
          paidAt: input.paidAt ?? new Date(),
        },
      });
      return { settled: true, alreadySettled: true, orderId: existingOrder.id };
    }

    // 1. Underlying system order so the order lifecycle stays uniform.
    const order = await tx.order.create({
      data: {
        userId: storefront.userId, // fulfilled via the store owner's account
        packageId: row.product.packageId,
        phoneNumber: row.customerPhone,
        network: row.product.dataPackage.network,
        gbAmount: row.product.dataPackage.gbAmount,
        amount: fromPesewas(row.sellingPrice),
        status: "PENDING",
        source: "STOREFRONT",
        externalReference: row.paymentReference,
        failureReason: mtnNote ?? null,
      },
    });

    // 2. Link + mark the storefront order paid atomically only if still unsettled.
    const claimed = await tx.storefrontOrder.updateMany({
      where: { id: row.id, underlyingOrderId: null },
      data: {
        status: "PENDING",
        commissionState: "PENDING",
        underlyingOrderId: order.id,
        paidAt: input.paidAt ?? new Date(),
      },
    });
    if (claimed.count === 0) {
      throw new Error(`Concurrent storefront settlement detected for ${row.id}`);
    }

    // 3. Commission enters the wallet as pending (§25).
    await applyLedgerEntry(tx, wallet.id, {
      type: "COMMISSION",
      amount: row.commission,
      reference: storefrontOrderCode(row.seq),
      description: `Storefront sale ${storefrontOrderCode(row.seq)}`,
    });

    // 4. Distribute cascading affiliate commissions to parent agents
    await distributeAffiliateCommissions(tx, {
      originOrderId: order.id,
      userId: storefront.userId,
      packageId: row.product.packageId,
      gbAmount: row.product.dataPackage.gbAmount,
      network: row.product.dataPackage.network,
      amount: fromPesewas(row.productCost),
    });

    return { settled: true, alreadySettled: false, orderId: order.id };
  });

  return txResult;
}

/**
 * Verifies a storefront payment directly with Paystack and settles the order if successful.
 * This is idempotent and self-healing: safe to call from webhooks, callbacks, order pages,
 * tracking lookups, or cron jobs.
 */
export async function verifyAndSettleStorefrontOrder(reference: string): Promise<{
  settled: boolean;
  alreadySettled: boolean;
  orderId?: number;
  reason?: string;
}> {
  try {
    const row = await prisma.storefrontOrder.findUnique({
      where: { paymentReference: reference },
    });
    if (!row) {
      return { settled: false, alreadySettled: false, reason: "Storefront order not found" };
    }
    if (row.underlyingOrderId) {
      // Self-healing: Ensure the underlying order is actually dispatched if it was left in PENDING without a providerReference
      const underlying = await prisma.order.findUnique({
        where: { id: row.underlyingOrderId },
        select: { id: true, status: true, providerReference: true },
      });
      if (underlying && underlying.status === "PENDING" && !underlying.providerReference) {
        try {
          const { getProviderRoutingConfig, dispatchOrder, shouldAutoDispatch } = await import("./provider-apis/router");
          const config = await getProviderRoutingConfig();
          if (shouldAutoDispatch(config)) {
            dispatchOrder(underlying.id).catch((err) => {
              console.error(`Auto-dispatch failed for existing storefront order #${underlying.id}:`, err);
            });
          }
        } catch (err) {
          console.error("Storefront auto-dispatch check failed for existing order:", err);
        }
      }
      return { settled: true, alreadySettled: true, orderId: row.underlyingOrderId };
    }

    // Strict gateway verification (Paystack or Moolre): status must be success, currency GHS, amount match (tolerance of 2 pesewas for fee rounding)
    const verification = await verifyGatewayTransaction(reference);
    const currentFeePercent = await getPaystackFeePercentAsync();
    const expectedWithFee = row.sellingPrice + Math.round(row.sellingPrice * (currentFeePercent / 100));
    const legacyWithFee = row.sellingPrice + Math.round(row.sellingPrice * 0.02);
    const isAmountMatch =
      typeof verification.amount === "number" &&
      verification.amount > 0 &&
      (Math.abs(verification.amount - expectedWithFee) <= 2 ||
       Math.abs(verification.amount - legacyWithFee) <= 2 ||
       Math.abs(verification.amount - row.sellingPrice) <= 2);

    if (
      verification.status !== "success" ||
      verification.currency !== PAYSTACK_CURRENCY ||
      !isAmountMatch
    ) {
      return {
        settled: false,
        alreadySettled: false,
        reason: `Payment unverified or invalid amount (status: ${verification.status}, amount: ${verification.amount ?? 0}, expected: ${expectedWithFee} or ${row.sellingPrice})`,
      };
    }

    const result = await settleStorefrontPayment({
      reference,
      paystackAmount: verification.amount,
      paidAt: new Date(),
    });

    if (result.settled) {
      const orderId =
        result.orderId ??
        (
          await prisma.storefrontOrder.findUnique({
            where: { id: row.id },
            select: { underlyingOrderId: true },
          })
        )?.underlyingOrderId ??
        undefined;

      if (orderId && !result.alreadySettled) {
        // Automatically dispatch storefront order to assigned API provider (TSKCONNECT / Bigwindata / GHConnect)
        try {
          const { getProviderRoutingConfig, dispatchOrder, shouldAutoDispatch } = await import("./provider-apis/router");
          const config = await getProviderRoutingConfig();
          if (shouldAutoDispatch(config)) {
            dispatchOrder(orderId).catch((err) => {
              console.error(`Auto-dispatch failed for storefront order #${orderId}:`, err);
            });
          }
        } catch (err) {
          console.error("Storefront auto-dispatch check failed:", err);
        }
      }
      return {
        settled: true,
        alreadySettled: Boolean(result.alreadySettled),
        orderId,
      };
    }

    return { settled: false, alreadySettled: false, reason: result.reason };
  } catch (err) {
    console.error(`Error verifying/settling storefront order ${reference}:`, err);
    return {
      settled: false,
      alreadySettled: false,
      reason: err instanceof Error ? err.message : "Verification error",
    };
  }
}

/**
 * Reconciles any unsettled storefront orders from the last `hoursBack` hours.
 * For each order without an underlying MyCediNet order, it queries Paystack.
 * If the user paid, it settles the order and dispatches it for processing!
 * Also verifies and triggers auto-dispatch for any storefront orders whose
 * underlying order was created but remained undispatched in PENDING status.
 */
export async function reconcileUnsettledStorefrontOrders(hoursBack = 48): Promise<{
  checked: number;
  settledCount: number;
  results: Array<{ reference: string; settled: boolean; reason?: string }>;
}> {
  const cutoff = new Date(Date.now() - hoursBack * 60 * 60 * 1000);
  const unsettled = await prisma.storefrontOrder.findMany({
    where: {
      underlyingOrderId: null,
      createdAt: { gte: cutoff },
    },
    select: { paymentReference: true },
    take: 50,
    orderBy: { createdAt: "desc" },
  });

  let settledCount = 0;
  const results: Array<{ reference: string; settled: boolean; reason?: string }> = [];

  for (const item of unsettled) {
    const res = await verifyAndSettleStorefrontOrder(item.paymentReference);
    if (res.settled && !res.alreadySettled) {
      settledCount++;
    }
    results.push({
      reference: item.paymentReference,
      settled: res.settled,
      reason: res.reason,
    });
  }

  // Also check recently settled storefront orders whose underlying order is still PENDING with no providerReference
  try {
    const undispatched = await prisma.storefrontOrder.findMany({
      where: {
        underlyingOrderId: { not: null },
        underlyingOrder: {
          status: "PENDING",
          providerReference: null,
        },
        createdAt: { gte: cutoff },
      },
      select: { underlyingOrderId: true },
      take: 50,
      orderBy: { createdAt: "desc" },
    });

    for (const item of undispatched) {
      if (item.underlyingOrderId) {
        try {
          const { getProviderRoutingConfig, dispatchOrder, shouldAutoDispatch } = await import("./provider-apis/router");
          const config = await getProviderRoutingConfig();
          if (shouldAutoDispatch(config)) {
            await dispatchOrder(item.underlyingOrderId);
          }
        } catch (err: any) {
          console.error(`Auto-dispatch failed during reconciliation for order #${item.underlyingOrderId}:`, err?.message || err);
        }
      }
    }
  } catch (err: any) {
    console.error("Error during undispatched storefront orders check:", err?.message || err);
  }

  return { checked: unsettled.length, settledCount, results };
}

/**
 * Approves a withdrawal: debits the wallet balance, writes the ledger row and
 * flips the request state — all atomically (§28).
 */
export async function approveWithdrawal(withdrawalId: string, adminNote?: string, processedBy?: string) {
  return prisma.$transaction(async (tx) => {
    const wd = await tx.storefrontWithdrawal.findUnique({ where: { id: withdrawalId } });
    if (!wd) throw new Error("Withdrawal not found");
    if (wd.status !== "PENDING") throw new Error("Withdrawal is not pending review");

    const wallet = await tx.storefrontWallet.findUnique({ where: { userId: wd.userId } });
    if (!wallet || wallet.balance < wd.amount) throw new Error("Insufficient wallet balance");

    const ref = wd.reference ?? withdrawalCode(wd.seq);
    const payoutGHS = fromPesewas(wd.netAmount ?? Math.max(0, wd.amount - (wd.fee ?? 0))).toFixed(2);

    await applyLedgerEntry(tx, wallet.id, {
      type: "WITHDRAWAL",
      amount: -wd.amount,
      reference: ref,
      description: wd.network ? `MoMo payout via ${wd.network}` : "MoMo payout",
    });

    const updated = await tx.storefrontWithdrawal.update({
      where: { id: withdrawalId },
      data: {
        status: "APPROVED",
        adminNote: adminNote ?? wd.adminNote,
        processedBy,
        processedAt: new Date(),
      },
    });

    await tx.notification.create({
      data: {
        userId: wd.userId,
        type: "SUCCESS",
        title: "Withdrawal Approved",
        message: `Your storefront withdrawal ${ref} (GHS ${payoutGHS} net${wd.momoNumber ? ` to ${wd.momoNumber}` : ""}) has been approved.`,
        link: "/dashboard/storefront/wallet",
        read: false,
      },
    });

    return updated;
  });
}

/** Rejects a pending withdrawal without touching the wallet (§28). */
export async function rejectWithdrawal(withdrawalId: string, adminNote?: string, processedBy?: string) {
  return prisma.$transaction(async (tx) => {
    const wd = await tx.storefrontWithdrawal.findUnique({ where: { id: withdrawalId } });
    if (!wd) throw new Error("Withdrawal not found");
    if (wd.status !== "PENDING") throw new Error("Withdrawal is not pending review");

    const ref = wd.reference ?? withdrawalCode(wd.seq);
    const amountGHS = fromPesewas(wd.amount).toFixed(2);
    const reasonText = (adminNote ?? "").trim();

    const updated = await tx.storefrontWithdrawal.update({
      where: { id: withdrawalId },
      data: {
        status: "REJECTED",
        adminNote: adminNote ?? wd.adminNote,
        processedBy,
        processedAt: new Date(),
      },
    });

    await tx.notification.create({
      data: {
        userId: wd.userId,
        type: "DANGER",
        title: "Withdrawal Rejected",
        message: `Your storefront withdrawal ${ref} (GHS ${amountGHS}) was rejected.${reasonText ? ` Reason: ${reasonText}` : ""}`,
        link: "/dashboard/storefront/wallet",
        read: false,
      },
    });

    return updated;
  });
}

/**
 * Synchronizes a storefront's products with the store owner's active pricing profile.
 * - Guarantees that every active DataPackage is present in StorefrontProduct.
 * - When force = true: resets selling prices to the agent's current pricing profile prices.
 * - When force = false: creates missing products at the pricing profile price, and heals
 *   any existing sellingPrice that is 0 or below the current wholesale cost.
 */
/**
 * Resolves wholesale prices for a list of packages in bulk with minimal DB roundtrips.
 * Uses canonical resolveUserWholesalePrice to guarantee 100% price consistency across packages catalog & storefront.
 */
export async function resolveStorefrontWholesalePrices(
  owner: { id: string; role?: string; pricingProfileId?: string | null; referredById?: string | null },
  packages: Array<{ id: string; network: string; gbAmount: number; retailPriceGHS?: number | null }>
): Promise<Map<string, number>> {
  const { resolveUserWholesalePrice } = await import("./orders");
  const priceMap = new Map<string, number>();

  await Promise.all(
    packages.map(async (pkg) => {
      const price = await resolveUserWholesalePrice(owner, pkg);
      priceMap.set(pkg.id, price);
    })
  );

  return priceMap;
}

/**
 * Synchronizes a storefront's products with the store owner's active pricing profile.
 * - Guarantees that every active DataPackage is present in StorefrontProduct.
 * - When force = true: resets selling prices to the agent's current pricing profile prices.
 * - When force = false: creates missing products at the pricing profile price, and heals
 *   any existing sellingPrice that is 0, below wholesale cost, or stuck on stale seed defaults.
 */
export async function syncStorefrontProducts(
  storefrontId: string,
  options?: { force?: boolean }
): Promise<{ count: number; updated: number }> {
  const storefront = await prisma.storefront.findUnique({
    where: { id: storefrontId },
    select: { id: true, userId: true },
  });
  if (!storefront) return { count: 0, updated: 0 };

  const owner = await prisma.user.findUnique({
    where: { id: storefront.userId },
    select: { id: true, role: true, pricingProfileId: true, referredById: true },
  });
  if (!owner) return { count: 0, updated: 0 };

  const [activePackages, existingProducts] = await Promise.all([
    prisma.dataPackage.findMany({
      where: { active: true },
      orderBy: [{ network: "asc" }, { gbAmount: "asc" }, { sortOrder: "asc" }],
    }),
    prisma.storefrontProduct.findMany({
      where: { storefrontId: storefront.id },
    }),
  ]);

  const existingMap = new Map(existingProducts.map((p) => [p.packageId, p]));

  const pricesByPkgId = await resolveStorefrontWholesalePrices(owner, activePackages);

  const operations: Prisma.PrismaPromise<any>[] = [];
  let updated = 0;

  for (const pkg of activePackages) {
    const wholesalePriceGHS = pricesByPkgId.get(pkg.id) ?? pkg.retailPriceGHS ?? 0;
    const wholesalePriceP = toPesewas(wholesalePriceGHS);
    const existing = existingMap.get(pkg.id);

    if (!existing) {
      operations.push(
        prisma.storefrontProduct.create({
          data: {
            storefrontId: storefront.id,
            packageId: pkg.id,
            sellingPrice: wholesalePriceP,
            isActive: true,
          },
        })
      );
      updated++;
    } else if (options?.force) {
      if (existing.sellingPrice !== wholesalePriceP || !existing.isActive) {
        operations.push(
          prisma.storefrontProduct.update({
            where: { id: existing.id },
            data: {
              sellingPrice: wholesalePriceP,
              isActive: true,
            },
          })
        );
        updated++;
      }
    } else {
      if (existing.sellingPrice < wholesalePriceP || existing.sellingPrice <= 0) {
        operations.push(
          prisma.storefrontProduct.update({
            where: { id: existing.id },
            data: {
              sellingPrice: wholesalePriceP,
            },
          })
        );
        updated++;
      }
    }
  }

  if (operations.length > 0) {
    await prisma.$transaction(operations);
  }

  return { count: activePackages.length, updated };
}

export async function syncAllStorefrontsForUser(
  userId: string,
  options?: { force?: boolean }
): Promise<void> {
  const storefronts = await prisma.storefront.findMany({
    where: { userId },
    select: { id: true },
  });
  for (const sf of storefronts) {
    await syncStorefrontProducts(sf.id, options);
  }
}

export async function syncAllStorefrontsForProfile(
  profileId: string
): Promise<void> {
  const users = await prisma.user.findMany({
    where: { pricingProfileId: profileId },
    select: { id: true },
  });
  for (const u of users) {
    await syncAllStorefrontsForUser(u.id);
  }

  // Also check if this profile is the active RESELLER profile
  const profile = await prisma.pricingProfile.findUnique({
    where: { id: profileId },
    select: { type: true, active: true },
  });
  if (profile?.active && (profile.type === "RESELLER" || profile.type === "WHOLESALE")) {
    const inheritedUsers = await prisma.user.findMany({
      where: {
        pricingProfileId: null,
        role: { in: ["RESELLER", "AGENT"] },
      },
      select: { id: true },
    });
    for (const u of inheritedUsers) {
      await syncAllStorefrontsForUser(u.id);
    }
  }
}


