import { prisma } from "@/lib/prisma";
import { resolveUserWholesalePrice } from "@/lib/orders";

/**
 * Generate a clean, attractive affiliate referral code.
 * e.g. "FELIX482" or "AGENT7192"
 */
export function generateAffiliateCode(name?: string): string {
  let prefix = "AGT";
  if (name) {
    const clean = name.replace(/[^a-zA-Z]/g, "").toUpperCase();
    if (clean.length >= 3) {
      prefix = clean.slice(0, 5);
    }
  }
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}${randomSuffix}`;
}

/**
 * Ensure a user has an affiliate code assigned.
 * If not, generates a unique code and persists it.
 */
export async function ensureUserAffiliateCode(
  userId: string,
  name?: string,
  client: any = prisma
): Promise<string> {
  const existing = await client.user.findUnique({
    where: { id: userId },
    select: { affiliateCode: true, name: true },
  });

  if (existing?.affiliateCode) {
    return existing.affiliateCode;
  }

  let code = generateAffiliateCode(name || existing?.name);
  let isUnique = false;
  let attempts = 0;

  while (!isUnique && attempts < 10) {
    const check = await client.user.findUnique({
      where: { affiliateCode: code },
      select: { id: true },
    });
    if (!check) {
      isUnique = true;
    } else {
      code = generateAffiliateCode(name || existing?.name);
      attempts++;
    }
  }

  await client.user.update({
    where: { id: userId },
    data: { affiliateCode: code },
  });

  return code;
}

export interface DistributeCommissionInput {
  originOrderId: number;
  userId: string; // The user whose account placed or originated the order
  packageId?: string | null;
  gbAmount: number;
  network: string;
  amount: number; // Wholesale/settlement amount paid by this user
}

export const MAX_AFFILIATE_TIERS = 3;

/**
 * Distribute cascading affiliate commissions up the referrer hierarchy (up to 3 levels deep).
 * Commissions are credited to the separate Affiliate Wallet (affiliateBalance),
 * keeping them isolated from the user's primary operating wallet.
 */
export async function distributeAffiliateCommissions(
  tx: any,
  input: DistributeCommissionInput
): Promise<Array<{ beneficiaryId: string; amount: number; tierLevel: number }>> {
  if (!input.userId || !input.amount || input.amount <= 0) {
    return [];
  }

  // 1. Resolve package
  let pkg: { id: string; gbAmount: number; network: string; retailPriceGHS?: number | null } | null = null;
  if (input.packageId) {
    pkg = await tx.dataPackage.findUnique({
      where: { id: input.packageId },
      select: { id: true, gbAmount: true, network: true, retailPriceGHS: true },
    });
  }
  if (!pkg && input.network && input.gbAmount) {
    pkg = await tx.dataPackage.findUnique({
      where: {
        network_gbAmount: {
          network: input.network.toUpperCase(),
          gbAmount: input.gbAmount,
        },
      },
      select: { id: true, gbAmount: true, network: true, retailPriceGHS: true },
    });
  }

  if (!pkg) {
    return [];
  }

  // 2. Walk up the referrer hierarchy up to MAX_AFFILIATE_TIERS (3 levels deep)
  const distributed: Array<{ beneficiaryId: string; amount: number; tierLevel: number }> = [];
  const visited = new Set<string>([input.userId]);
  let currentUserId = input.userId;
  let childCost = input.amount;

  for (let tierLevel = 1; tierLevel <= MAX_AFFILIATE_TIERS; tierLevel++) {
    const currentUser = await tx.user.findUnique({
      where: { id: currentUserId },
      select: { id: true, referredById: true },
    });

    if (!currentUser?.referredById) {
      break;
    }

    const parentId = currentUser.referredById;
    if (visited.has(parentId)) {
      break; // Prevent infinite loops on any circular referral data
    }
    visited.add(parentId);

    const parent = await tx.user.findUnique({
      where: { id: parentId },
      select: { id: true, name: true, email: true, balance: true, affiliateBalance: true },
    });

    if (!parent) {
      break;
    }

    // What is this upline agent's wholesale cost for this package?
    const parentCost = await resolveUserWholesalePrice(parent.id, pkg, 0, tx);

    // Margin between what the direct downline tier paid and this agent's wholesale cost
    const profit = Math.round((childCost - parentCost) * 100) / 100;

    if (profit > 0) {
      await tx.user.update({
        where: { id: parent.id },
        data: { affiliateBalance: { increment: profit } },
      });

      await tx.affiliateCommission.create({
        data: {
          beneficiaryId: parent.id,
          sourceUserId: input.userId,
          originOrderId: input.originOrderId,
          packageId: pkg.id,
          amount: profit,
          subAgentCost: childCost,
          agentCost: parentCost,
          tierLevel,
          status: "PAID",
        },
      });

      distributed.push({
        beneficiaryId: parent.id,
        amount: profit,
        tierLevel,
      });
    }

    // Cascade up to the next tier
    currentUserId = parent.id;
    childCost = parentCost;
  }

  return distributed;
}

/**
 * Reverse affiliate commissions when an order is cancelled or refunded.
 * Debits from the separate Affiliate Wallet (affiliateBalance).
 */
export async function reverseAffiliateCommissions(
  tx: any,
  originOrderId: number
): Promise<number> {
  const commissions = await tx.affiliateCommission.findMany({
    where: { originOrderId, status: "PAID" },
  });

  if (!commissions || commissions.length === 0) return 0;

  let totalReversed = 0;

  for (const c of commissions) {
    // Deduct the credited commission from beneficiary's affiliate wallet balance
    await tx.user.update({
      where: { id: c.beneficiaryId },
      data: { affiliateBalance: { decrement: c.amount } },
    });

    // Mark commission as REVERSED
    await tx.affiliateCommission.update({
      where: { id: c.id },
      data: { status: "REVERSED" },
    });

    totalReversed += c.amount;
  }

  return totalReversed;
}

/**
 * Fetch overview data for agent's affiliate dashboard.
 */
export async function getAgentAffiliateOverview(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, affiliateCode: true, balance: true, affiliateBalance: true },
  });

  if (!user) throw new Error("User not found");

  const affiliateCode = await ensureUserAffiliateCode(userId, user.name);

  // 3-tier downline agents (Tier 1 = direct, Tier 2 = sub-sub, Tier 3 = 3rd level)
  const subAgentSelect = {
    id: true,
    name: true,
    email: true,
    phone: true,
    status: true,
    balance: true,
    createdAt: true,
    role: true,
    parentAgent: { select: { name: true } },
    _count: {
      select: { orders: true },
    },
  };

  const tier1Agents = await prisma.user.findMany({
    where: { referredById: userId },
    select: subAgentSelect,
    orderBy: { createdAt: "desc" },
  });

  const tier1Ids = tier1Agents.map((a) => a.id);
  const tier2Agents = tier1Ids.length
    ? await prisma.user.findMany({
        where: { referredById: { in: tier1Ids } },
        select: subAgentSelect,
        orderBy: { createdAt: "desc" },
      })
    : [];

  const tier2Ids = tier2Agents.map((a) => a.id);
  const tier3Agents = tier2Ids.length
    ? await prisma.user.findMany({
        where: { referredById: { in: tier2Ids } },
        select: subAgentSelect,
        orderBy: { createdAt: "desc" },
      })
    : [];

  const allDownline = [
    ...tier1Agents.map((sa) => ({ ...sa, tierLevel: 1 as const })),
    ...tier2Agents.map((sa) => ({ ...sa, tierLevel: 2 as const })),
    ...tier3Agents.map((sa) => ({ ...sa, tierLevel: 3 as const })),
  ];

  // Total commissions earned
  const commissionAgg = await prisma.affiliateCommission.aggregate({
    where: {
      beneficiaryId: userId,
      status: "PAID",
    },
    _sum: { amount: true },
    _count: { id: true },
  });

  // Recent commission transactions
  const recentCommissions = await prisma.affiliateCommission.findMany({
    where: { beneficiaryId: userId },
    include: {
      sourceUser: {
        select: { name: true, email: true },
      },
      originOrder: {
        select: { id: true, network: true, gbAmount: true, createdAt: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  // Withdrawals history
  const withdrawals = await prisma.affiliateWithdrawal.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  const approvedWithdrawalsAgg = await prisma.affiliateWithdrawal.aggregate({
    where: { userId, status: "APPROVED" },
    _sum: { amount: true },
  });

  const pendingWithdrawal = await prisma.affiliateWithdrawal.findFirst({
    where: { userId, status: "PENDING" },
  });

  const [storefront, storefrontWallet, tierGroups, wdSettings] = await Promise.all([
    prisma.storefront.findUnique({
      where: { userId },
      select: { id: true, slug: true, name: true },
    }),
    prisma.storefrontWallet.findUnique({
      where: { userId },
      select: { balance: true },
    }),
    prisma.affiliateCommission.groupBy({
      by: ["tierLevel"],
      where: { beneficiaryId: userId, status: "PAID" },
      _sum: { amount: true },
    }),
    (async () => {
      const { getWithdrawalSettings } = await import("@/lib/withdrawal-settings");
      return getWithdrawalSettings();
    })(),
  ]);

  const tierBreakdown = { tier1: 0, tier2: 0, tier3: 0 };
  for (const g of tierGroups) {
    if (g.tierLevel === 1) tierBreakdown.tier1 = g._sum.amount ?? 0;
    else if (g.tierLevel === 2) tierBreakdown.tier2 = g._sum.amount ?? 0;
    else if (g.tierLevel === 3) tierBreakdown.tier3 = g._sum.amount ?? 0;
  }

  return {
    affiliateCode,
    affiliateBalance: user.affiliateBalance ?? 0,
    mainBalance: user.balance ?? 0,
    storefrontBalance: (storefrontWallet?.balance ?? 0) / 100,
    hasStorefront: Boolean(storefront),
    storefrontSlug: storefront?.slug ?? null,
    tierBreakdown,
    directSubAgentsCount: tier1Agents.length,
    totalNetworkAgentsCount: allDownline.length,
    totalCommissionsEarned: commissionAgg._sum.amount ?? 0,
    totalCommissionsCount: commissionAgg._count.id ?? 0,
    totalWithdrawn: approvedWithdrawalsAgg._sum.amount ?? 0,
    hasPendingWithdrawal: Boolean(pendingWithdrawal),
    pendingWithdrawalAmount: pendingWithdrawal?.amount ?? 0,
    withdrawalSettings: {
      enabled: wdSettings.enabled,
      minWithdrawalGHS: wdSettings.affiliateMinWithdrawalGHS,
      maxWithdrawalGHS: wdSettings.maxWithdrawalGHS,
      minWithdrawalPercent: wdSettings.minWithdrawalPercent,
      feeType: wdSettings.feeType,
      feePercent: wdSettings.feePercent,
      feeFixedGHS: wdSettings.feeFixedGHS,
      balanceTierFeeEnabled: wdSettings.balanceTierFeeEnabled,
      minWithdrawalBypassed:
        wdSettings.minWithdrawalBypassAll || wdSettings.minWithdrawalBypassUserIds.includes(userId),
    },
    withdrawals: withdrawals.map((w) => ({
      id: w.id,
      amount: w.amount,
      fee: w.fee,
      netAmount: w.netAmount,
      payoutMethod: w.payoutMethod,
      network: w.network,
      momoNumber: w.momoNumber,
      accountName: w.accountName,
      status: w.status,
      reference: w.reference,
      note: w.note,
      adminNote: w.adminNote,
      createdAt: w.createdAt,
    })),
    subAgents: allDownline.map((sa) => ({
      id: sa.id,
      name: sa.name,
      email: sa.email,
      phone: sa.phone,
      status: sa.status,
      balance: sa.balance ?? 0,
      joinedAt: sa.createdAt,
      orderCount: sa._count.orders,
      tierLevel: sa.tierLevel,
      referredByName: sa.parentAgent?.name ?? null,
    })),
    recentCommissions: recentCommissions.map((c) => ({
      id: c.id,
      amount: c.amount,
      subAgentCost: c.subAgentCost,
      agentCost: c.agentCost,
      tierLevel: c.tierLevel,
      status: c.status,
      createdAt: c.createdAt,
      sourceUserName: c.sourceUser?.name || "Sub-agent",
      orderId: c.originOrderId,
      network: c.originOrder?.network,
      gbAmount: c.originOrder?.gbAmount,
    })),
  };
}

export interface RequestWithdrawalInput {
  amount: number;
  payoutMethod: "MOMO" | "MAIN_WALLET" | "STOREFRONT_WALLET";
  network?: string;
  momoNumber?: string;
  accountName?: string;
}

/**
 * Handle agent withdrawal request from their separate Affiliate Wallet.
 */
export async function requestAffiliateWithdrawal(
  userId: string,
  input: RequestWithdrawalInput
) {
  const amount = Math.round(input.amount * 100) / 100;
  if (isNaN(amount) || amount <= 0) {
    throw new Error("Invalid withdrawal amount.");
  }

  const {
    getWithdrawalSettings,
    computeTieredWithdrawalFee,
    computeEffectiveMinWithdrawal,
  } = await import("@/lib/withdrawal-settings");
  const wdSettings = await getWithdrawalSettings();

  if (input.payoutMethod === "MOMO") {
    if (!wdSettings.enabled) {
      throw new Error("Withdrawals are currently disabled by the administrator.");
    }
    if (amount > wdSettings.maxWithdrawalGHS) {
      throw new Error(`Maximum MoMo withdrawal is GHS ${wdSettings.maxWithdrawalGHS.toFixed(2)}.`);
    }
  } else if (amount < 1) {
    throw new Error("Minimum wallet transfer is GHS 1.00.");
  }

  return await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, balance: true, affiliateBalance: true, email: true },
    });

    if (!user) throw new Error("User not found.");

    if (user.affiliateBalance < amount) {
      throw new Error(
        `Insufficient affiliate balance. Available: GHS ${user.affiliateBalance.toFixed(2)}, Requested: GHS ${amount.toFixed(2)}.`
      );
    }

    if (input.payoutMethod === "MOMO") {
      const bounds = computeEffectiveMinWithdrawal(
        user.affiliateBalance,
        { ...wdSettings, minWithdrawalGHS: wdSettings.affiliateMinWithdrawalGHS },
        userId
      );
      if (amount < bounds.effectiveMinGHS) {
        throw new Error(
          bounds.appliedByPercent
            ? `Minimum MoMo withdrawal is GHS ${bounds.effectiveMinGHS.toFixed(2)} (${wdSettings.minWithdrawalPercent}% of your GHS ${user.affiliateBalance.toFixed(2)} available affiliate balance).`
            : `Minimum MoMo withdrawal is GHS ${bounds.effectiveMinGHS.toFixed(2)}.`
        );
      }
    }

    if (input.payoutMethod === "MAIN_WALLET") {
      // 1. Instant transfer to main operating wallet:
      // Decrement affiliate balance
      await tx.user.update({
        where: { id: userId },
        data: {
          affiliateBalance: { decrement: amount },
          balance: { increment: amount },
        },
      });

      // 2. Create approved AffiliateWithdrawal record
      const withdrawal = await tx.affiliateWithdrawal.create({
        data: {
          userId,
          amount,
          fee: 0,
          netAmount: amount,
          payoutMethod: "MAIN_WALLET",
          status: "APPROVED",
          reference: `TRF-${Date.now().toString(36).toUpperCase()}`,
          note: "Instant transfer to main operating balance",
          processedBy: "system",
          processedAt: new Date(),
        },
      });

      // 3. Ledger record for the primary operating wallet
      await tx.walletTransaction.create({
        data: {
          userId,
          type: "TOPUP",
          amount,
          status: "APPROVED",
          reference: `affiliate_trf:${withdrawal.id}`,
          note: `Transfer from Affiliate Wallet (Ref #${withdrawal.reference})`,
        },
      });

      return withdrawal;
    } else if (input.payoutMethod === "STOREFRONT_WALLET") {
      // Instant transfer to Storefront Wallet (withdrawable storefront balance in pesewas)
      const storefront = await tx.storefront.findUnique({
        where: { userId },
        select: { id: true },
      });

      if (!storefront) {
        throw new Error(
          "You need to set up your Storefront before transferring funds to your Storefront Wallet."
        );
      }

      let sfWallet = await tx.storefrontWallet.findUnique({
        where: { userId },
        select: { id: true },
      });
      if (!sfWallet) {
        sfWallet = await tx.storefrontWallet.create({
          data: { userId, balance: 0, pendingBalance: 0 },
          select: { id: true },
        });
      }

      // Decrement affiliate balance
      await tx.user.update({
        where: { id: userId },
        data: { affiliateBalance: { decrement: amount } },
      });

      const reference = `STF-TRF-${Date.now().toString(36).toUpperCase()}`;

      // Create approved AffiliateWithdrawal record
      const withdrawal = await tx.affiliateWithdrawal.create({
        data: {
          userId,
          amount,
          fee: 0,
          netAmount: amount,
          payoutMethod: "STOREFRONT_WALLET",
          status: "APPROVED",
          reference,
          note: "Instant transfer to Storefront Wallet",
          processedBy: "system",
          processedAt: new Date(),
        },
      });

      // Credit Storefront Wallet via immutable ledger entry (amount in pesewas)
      const { applyLedgerEntry } = await import("@/lib/storefront");
      await applyLedgerEntry(tx, sfWallet.id, {
        type: "ADJUSTMENT",
        amount: Math.round(amount * 100),
        reference,
        description: `Transfer from Affiliate Wallet (Ref #${reference})`,
      });

      return withdrawal;
    } else {
      // Mobile Money payout request
      if (!input.network || !input.momoNumber || !input.accountName) {
        throw new Error("Network, Mobile Money number, and Account name are required for MoMo payouts.");
      }

      // Check if user has an active pending withdrawal
      const existingPending = await tx.affiliateWithdrawal.findFirst({
        where: { userId, status: "PENDING" },
      });

      if (existingPending) {
        throw new Error("You already have a pending withdrawal awaiting review.");
      }

      // Deduct immediately from affiliate balance into escrow
      await tx.user.update({
        where: { id: userId },
        data: { affiliateBalance: { decrement: amount } },
      });

      const feeInfo = computeTieredWithdrawalFee(
        amount,
        { ...wdSettings, minWithdrawalGHS: wdSettings.affiliateMinWithdrawalGHS },
        user.affiliateBalance
      );
      if (amount <= feeInfo.feeGHS) {
        throw new Error(`Withdrawal amount must be greater than the GHS ${feeInfo.feeGHS.toFixed(2)} fee (${feeInfo.label}).`);
      }
      const fee = feeInfo.feeGHS;
      const netAmount = Math.max(0, Math.round((amount - fee) * 100) / 100);

      const withdrawal = await tx.affiliateWithdrawal.create({
        data: {
          userId,
          amount,
          fee,
          netAmount,
          payoutMethod: "MOMO",
          network: input.network.toUpperCase(),
          momoNumber: input.momoNumber.trim(),
          accountName: input.accountName.trim(),
          status: "PENDING",
          reference: `AFF-WD-${Date.now().toString(36).toUpperCase()}`,
          note: `MoMo withdrawal request to ${input.network} (${input.momoNumber})${
            fee > 0 ? ` · Fee ${feeInfo.label}: GHS ${fee.toFixed(2)} · Net: GHS ${netAmount.toFixed(2)}` : ""
          }`,
        },
      });

      return withdrawal;
    }
  });
}

/**
 * Admin action: Approve MoMo affiliate withdrawal.
 */
export async function approveAffiliateWithdrawal(
  withdrawalId: string,
  adminLabel: string
) {
  return await prisma.$transaction(async (tx) => {
    const row = await tx.affiliateWithdrawal.findUnique({
      where: { id: withdrawalId },
    });

    if (!row) throw new Error("Withdrawal request not found.");
    if (row.status !== "PENDING") throw new Error(`Withdrawal is already ${row.status}.`);

    const updated = await tx.affiliateWithdrawal.update({
      where: { id: withdrawalId },
      data: {
        status: "APPROVED",
        processedBy: adminLabel,
        processedAt: new Date(),
      },
    });

    await tx.notification.create({
      data: {
        userId: row.userId,
        type: "SUCCESS",
        title: "Affiliate Withdrawal Approved",
        message: `Your affiliate withdrawal of GHS ${Number(row.amount).toFixed(2)}${row.momoNumber ? ` to ${row.momoNumber}` : ""} has been approved.`,
        link: "/dashboard/affiliate",
        read: false,
      },
    });

    return updated;
  });
}

/**
 * Admin action: Reject MoMo affiliate withdrawal and refund back to affiliate wallet.
 */
export async function rejectAffiliateWithdrawal(
  withdrawalId: string,
  reason: string,
  adminLabel: string
) {
  return await prisma.$transaction(async (tx) => {
    const row = await tx.affiliateWithdrawal.findUnique({
      where: { id: withdrawalId },
    });

    if (!row) throw new Error("Withdrawal request not found.");
    if (row.status !== "PENDING") throw new Error(`Withdrawal is already ${row.status}.`);

    // Refund amount back to affiliate balance
    await tx.user.update({
      where: { id: row.userId },
      data: { affiliateBalance: { increment: row.amount } },
    });

    const reasonText = (reason || "").trim();
    const updated = await tx.affiliateWithdrawal.update({
      where: { id: withdrawalId },
      data: {
        status: "REJECTED",
        adminNote: reasonText || "Rejected by administrator",
        processedBy: adminLabel,
        processedAt: new Date(),
      },
    });

    await tx.notification.create({
      data: {
        userId: row.userId,
        type: "DANGER",
        title: "Affiliate Withdrawal Rejected",
        message: `Your affiliate withdrawal of GHS ${Number(row.amount).toFixed(2)} was rejected and refunded to your affiliate balance.${reasonText ? ` Reason: ${reasonText}` : ""}`,
        link: "/dashboard/affiliate",
        read: false,
      },
    });

    return updated;
  });
}

/**
 * Fetch the agent's wholesale price sheet and configured sub-agent markup,
 * including promo pricing, audience targeting, freeze, and hide flags.
 */
export async function getAgentAffiliatePricingSheet(userId: string) {
  const packages = await prisma.dataPackage.findMany({
    where: { active: true },
    orderBy: [{ network: "asc" }, { gbAmount: "asc" }],
  });

  const customPrices = await prisma.affiliatePackagePrice.findMany({
    where: { agentId: userId },
  });

  const priceMap = new Map(customPrices.map((cp) => [cp.packageId, cp]));

  const pricingSheet = await Promise.all(
    packages.map(async (pkg) => {
      // What the agent themselves pays for this package
      const agentCost = await resolveUserWholesalePrice(userId, pkg);
      const cp = priceMap.get(pkg.id) ?? null;
      const subAgentWholesalePrice = cp?.priceGHS ?? agentCost;
      const profitMargin = Math.round((subAgentWholesalePrice - agentCost) * 100) / 100;

      return {
        packageId: pkg.id,
        network: pkg.network,
        name: pkg.name,
        gbAmount: pkg.gbAmount,
        retailPriceGHS: pkg.retailPriceGHS,
        agentCost,
        subAgentWholesalePrice,
        profitMargin,
        isCustomized: cp !== null,
        promoPriceGHS: cp?.promoPriceGHS ?? null,
        promoLabel: cp?.promoLabel ?? null,
        promoAudience: cp?.promoAudience ?? "ALL",
        promoRecipientIds: cp?.promoRecipientIds ?? [],
        promoStartsAt: cp?.promoStartsAt ? cp.promoStartsAt.toISOString() : null,
        promoEndsAt: cp?.promoEndsAt ? cp.promoEndsAt.toISOString() : null,
        isFrozen: cp?.isFrozen ?? false,
        isHidden: cp?.isHidden ?? false,
      };
    })
  );

  return pricingSheet;
}

/**
 * Save custom wholesale pricing & optional promo/freeze/hide settings for sub-agents.
 */
export async function saveAgentAffiliatePricingSheet(
  userId: string,
  prices: Array<{
    packageId: string;
    priceGHS: number;
    promoPriceGHS?: number | null;
    promoLabel?: string | null;
    promoAudience?: "ALL" | "SELECTED";
    promoRecipientIds?: string[];
    promoEndsAt?: string | null;
    isFrozen?: boolean;
    isHidden?: boolean;
  }>
) {
  const results: any[] = [];
  const allowedSubAgentIds = await getDownlineUserIds(userId);

  for (const item of prices) {
    if (typeof item.priceGHS !== "number" || isNaN(item.priceGHS)) continue;

    // Verify package exists
    const pkg = await prisma.dataPackage.findUnique({
      where: { id: item.packageId },
    });
    if (!pkg) continue;

    const agentCost = await resolveUserWholesalePrice(userId, pkg);

    // Ensure price is at least agent's wholesale cost to prevent selling at a loss
    const safePrice = Math.max(agentCost, Math.round(item.priceGHS * 100) / 100);

    const hasPromoInput = "promoPriceGHS" in item;
    let safePromoPrice: number | null | undefined = undefined;
    if (hasPromoInput) {
      if (item.promoPriceGHS === null || item.promoPriceGHS === undefined || Number(item.promoPriceGHS) <= 0) {
        safePromoPrice = null;
      } else {
        safePromoPrice = Math.max(agentCost, Math.round(Number(item.promoPriceGHS) * 100) / 100);
      }
    }

    const promoAudience =
      item.promoAudience === "SELECTED" ? "SELECTED" : item.promoAudience === "ALL" ? "ALL" : undefined;

    const sanitizedRecipients = Array.isArray(item.promoRecipientIds)
      ? item.promoRecipientIds.filter((id) => typeof id === "string" && allowedSubAgentIds.has(id))
      : undefined;

    const promoEndsAt =
      "promoEndsAt" in item
        ? item.promoEndsAt
          ? new Date(item.promoEndsAt)
          : null
        : undefined;
    const validPromoEndsAt =
      promoEndsAt instanceof Date && isNaN(promoEndsAt.getTime()) ? null : promoEndsAt;

    const updateData: any = { priceGHS: safePrice };
    const createData: any = {
      agentId: userId,
      packageId: item.packageId,
      priceGHS: safePrice,
    };

    if (hasPromoInput) {
      updateData.promoPriceGHS = safePromoPrice;
      createData.promoPriceGHS = safePromoPrice;
    }
    if ("promoLabel" in item) {
      const label = item.promoLabel ? String(item.promoLabel).trim().slice(0, 40) : null;
      updateData.promoLabel = label;
      createData.promoLabel = label;
    }
    if (promoAudience) {
      updateData.promoAudience = promoAudience;
      createData.promoAudience = promoAudience;
    }
    if (sanitizedRecipients !== undefined) {
      updateData.promoRecipientIds = sanitizedRecipients;
      createData.promoRecipientIds = sanitizedRecipients;
    }
    if (validPromoEndsAt !== undefined) {
      updateData.promoEndsAt = validPromoEndsAt;
      createData.promoEndsAt = validPromoEndsAt;
    }
    if (typeof item.isFrozen === "boolean") {
      updateData.isFrozen = item.isFrozen;
      createData.isFrozen = item.isFrozen;
    }
    if (typeof item.isHidden === "boolean") {
      updateData.isHidden = item.isHidden;
      createData.isHidden = item.isHidden;
    }

    const upserted = await prisma.affiliatePackagePrice.upsert({
      where: {
        agentId_packageId: {
          agentId: userId,
          packageId: item.packageId,
        },
      },
      update: updateData,
      create: createData,
    });

    results.push(upserted);
  }

  return results;
}

/**
 * Return the full set of user IDs in an agent's downline (up to 3 tiers).
 * Used to strictly scope promo targeting, notifications, and controls.
 */
export async function getDownlineUserIds(agentId: string): Promise<Set<string>> {
  const tier1 = await prisma.user.findMany({
    where: { referredById: agentId },
    select: { id: true },
  });
  const tier1Ids = tier1.map((u) => u.id);

  const tier2 = tier1Ids.length
    ? await prisma.user.findMany({
        where: { referredById: { in: tier1Ids } },
        select: { id: true },
      })
    : [];
  const tier2Ids = tier2.map((u) => u.id);

  const tier3 = tier2Ids.length
    ? await prisma.user.findMany({
        where: { referredById: { in: tier2Ids } },
        select: { id: true },
      })
    : [];

  return new Set<string>([...tier1Ids, ...tier2Ids, ...tier3.map((u) => u.id)]);
}

/**
 * Toggle freeze or hide status on a single affiliate package price.
 */
export async function setAgentPackageVisibility(
  agentId: string,
  packageId: string,
  patch: { isFrozen?: boolean; isHidden?: boolean }
) {
  const pkg = await prisma.dataPackage.findUnique({ where: { id: packageId } });
  if (!pkg) throw new Error("Package not found.");

  const agentCost = await resolveUserWholesalePrice(agentId, pkg);

  return await prisma.affiliatePackagePrice.upsert({
    where: { agentId_packageId: { agentId, packageId } },
    update: {
      ...(typeof patch.isFrozen === "boolean" ? { isFrozen: patch.isFrozen } : {}),
      ...(typeof patch.isHidden === "boolean" ? { isHidden: patch.isHidden } : {}),
    },
    create: {
      agentId,
      packageId,
      priceGHS: agentCost,
      isFrozen: Boolean(patch.isFrozen),
      isHidden: Boolean(patch.isHidden),
    },
  });
}

/**
 * Delete a custom affiliate package price override (mode="reset"),
 * or hide the package completely from sub-agents (mode="hide").
 */
export async function deleteOrHideAgentPackagePrice(
  agentId: string,
  packageId: string,
  mode: "reset" | "hide"
) {
  if (mode === "hide") {
    return await setAgentPackageVisibility(agentId, packageId, { isHidden: true });
  }
  await prisma.affiliatePackagePrice.deleteMany({
    where: { agentId, packageId },
  });
  return { deleted: true, packageId };
}

/**
 * Check if a sub-agent's parent agent has hidden or frozen packages.
 */
export async function getSubAgentPackageRestrictions(userId: string): Promise<{
  hiddenPackageIds: Set<string>;
  frozenPackageIds: Set<string>;
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { referredById: true },
  });
  if (!user?.referredById) {
    return { hiddenPackageIds: new Set(), frozenPackageIds: new Set() };
  }
  const rows = await prisma.affiliatePackagePrice.findMany({
    where: {
      agentId: user.referredById,
      OR: [{ isHidden: true }, { isFrozen: true }],
    },
    select: { packageId: true, isHidden: true, isFrozen: true },
  });
  const hiddenPackageIds = new Set<string>();
  const frozenPackageIds = new Set<string>();
  for (const r of rows) {
    if (r.isHidden) hiddenPackageIds.add(r.packageId);
    if (r.isFrozen) frozenPackageIds.add(r.packageId);
  }
  return { hiddenPackageIds, frozenPackageIds };
}

export interface AgentAnnouncement {
  enabled: boolean;
  title: string;
  message: string;
  tone: "info" | "success" | "warning" | "danger";
  updatedAt: string;
}

const ANNOUNCEMENT_KEY_PREFIX = "affiliate_announcement:";

export async function getAgentAnnouncement(agentId: string): Promise<AgentAnnouncement | null> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: `${ANNOUNCEMENT_KEY_PREFIX}${agentId}` },
    select: { value: true },
  });
  if (!row?.value) return null;
  try {
    const parsed = JSON.parse(row.value);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      enabled: Boolean(parsed.enabled),
      title: String(parsed.title || "").slice(0, 100),
      message: String(parsed.message || "").slice(0, 500),
      tone: ["info", "success", "warning", "danger"].includes(parsed.tone) ? parsed.tone : "info",
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export async function saveAgentAnnouncement(
  agentId: string,
  input: {
    enabled: boolean;
    title: string;
    message: string;
    tone?: "info" | "success" | "warning" | "danger";
  }
): Promise<AgentAnnouncement> {
  const payload: AgentAnnouncement = {
    enabled: Boolean(input.enabled),
    title: String(input.title || "").trim().slice(0, 100),
    message: String(input.message || "").trim().slice(0, 500),
    tone: input.tone && ["info", "success", "warning", "danger"].includes(input.tone) ? input.tone : "info",
    updatedAt: new Date().toISOString(),
  };

  await prisma.systemSetting.upsert({
    where: { key: `${ANNOUNCEMENT_KEY_PREFIX}${agentId}` },
    create: {
      key: `${ANNOUNCEMENT_KEY_PREFIX}${agentId}`,
      value: JSON.stringify(payload),
    },
    update: {
      value: JSON.stringify(payload),
    },
  });

  return payload;
}

/**
 * Fetch the upline main agent's dashboard announcement for a sub-agent.
 * Shows strictly on the sub-agent dashboard (NEVER on storefronts).
 */
export async function getUplineAnnouncementForUser(userId: string): Promise<(AgentAnnouncement & { fromName: string }) | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      referredById: true,
      parentAgent: { select: { name: true } },
    },
  });
  if (!user?.referredById) return null;
  const ann = await getAgentAnnouncement(user.referredById);
  if (!ann || !ann.enabled || (!ann.title && !ann.message)) return null;
  return {
    ...ann,
    fromName: user.parentAgent?.name || "Your Main Agent",
  };
}

export interface AgentPopupConfig {
  enabled: boolean;
  title: string;
  message: string;
  imageUrl: string | null;
  buttonLabel: string;
  buttonUrl: string;
  updatedAt: string;
}

const AGENT_POPUP_KEY_PREFIX = "affiliate_popup:";

export async function getAgentPopup(agentId: string): Promise<AgentPopupConfig | null> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: `${AGENT_POPUP_KEY_PREFIX}${agentId}` },
    select: { value: true },
  });
  if (!row?.value) return null;
  try {
    const parsed = JSON.parse(row.value);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      enabled: Boolean(parsed.enabled),
      title: String(parsed.title || "").slice(0, 120),
      message: String(parsed.message || "").slice(0, 800),
      imageUrl: parsed.imageUrl ? String(parsed.imageUrl) : null,
      buttonLabel: String(parsed.buttonLabel || "Got it").slice(0, 40),
      buttonUrl: String(parsed.buttonUrl || "").slice(0, 300),
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export async function saveAgentPopup(
  agentId: string,
  input: {
    enabled: boolean;
    title: string;
    message: string;
    imageUrl: string | null;
    buttonLabel: string;
    buttonUrl: string;
  }
): Promise<AgentPopupConfig> {
  const payload: AgentPopupConfig = {
    enabled: Boolean(input.enabled),
    title: String(input.title || "").trim().slice(0, 120),
    message: String(input.message || "").trim().slice(0, 800),
    imageUrl: input.imageUrl ? String(input.imageUrl).trim().slice(0, 500) : null,
    buttonLabel: String(input.buttonLabel || "Got it").trim().slice(0, 40) || "Got it",
    buttonUrl: String(input.buttonUrl || "").trim().slice(0, 300),
    updatedAt: new Date().toISOString(),
  };

  await prisma.systemSetting.upsert({
    where: { key: `${AGENT_POPUP_KEY_PREFIX}${agentId}` },
    create: {
      key: `${AGENT_POPUP_KEY_PREFIX}${agentId}`,
      value: JSON.stringify(payload),
    },
    update: {
      value: JSON.stringify(payload),
    },
  });

  return payload;
}

/**
 * Fetch the upline main agent's pop-up notification for a sub-agent.
 * Shows strictly on the sub-agent dashboard / partner hub (NEVER on storefronts).
 */
export async function getUplinePopupForUser(
  userId: string
): Promise<(AgentPopupConfig & { fromName: string }) | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      referredById: true,
      parentAgent: { select: { name: true } },
    },
  });
  if (!user?.referredById) return null;
  const popup = await getAgentPopup(user.referredById);
  if (!popup || !popup.enabled || (!popup.title && !popup.message && !popup.imageUrl)) {
    return null;
  }
  return {
    ...popup,
    fromName: user.parentAgent?.name || "Your Main Agent",
  };
}

/**
 * Send a notification to all downline sub-agents or specific selected ones.
 * Strictly scoped to this agent's downline so no agent can notify outsiders.
 */
export async function sendNotificationToSubAgents(
  agentId: string,
  input: {
    title: string;
    message: string;
    type?: "INFO" | "SUCCESS" | "WARNING" | "DANGER";
    target: "ALL" | "SELECTED";
    recipientIds?: string[];
  }
): Promise<{ sent: number }> {
  const title = String(input.title || "").trim().slice(0, 120);
  const message = String(input.message || "").trim().slice(0, 600);
  if (!title || !message) {
    throw new Error("Title and message are required.");
  }

  const downlineIds = await getDownlineUserIds(agentId);
  if (downlineIds.size === 0) {
    throw new Error("You have no sub-agents yet.");
  }

  let recipients: string[];
  if (input.target === "SELECTED") {
    const requested = Array.isArray(input.recipientIds) ? input.recipientIds : [];
    recipients = Array.from(new Set(requested.filter((id) => downlineIds.has(id))));
    if (recipients.length === 0) {
      throw new Error("Select at least one valid sub-agent from your network.");
    }
  } else {
    recipients = Array.from(downlineIds);
  }

  const type = input.type && ["INFO", "SUCCESS", "WARNING", "DANGER"].includes(input.type)
    ? input.type
    : "INFO";

  await prisma.notification.createMany({
    data: recipients.map((userId) => ({
      userId,
      type,
      title,
      message,
      link: "/agent",
      read: false,
    })),
  });

  return { sent: recipients.length };
}

/**
 * Allow a main agent to suspend (freeze) or re-enable one of their direct sub-agents.
 */
export async function setDirectSubAgentStatus(
  agentId: string,
  subAgentId: string,
  status: "ACTIVE" | "SUSPENDED"
) {
  const sub = await prisma.user.findUnique({
    where: { id: subAgentId },
    select: { id: true, name: true, referredById: true, role: true },
  });
  if (!sub || sub.referredById !== agentId) {
    throw new Error("Sub-agent not found in your direct downline.");
  }
  if (sub.role === "ADMIN" || sub.role === "STAFF") {
    throw new Error("Cannot modify platform staff accounts.");
  }

  const updated = await prisma.user.update({
    where: { id: subAgentId },
    data: { status },
    select: { id: true, name: true, status: true },
  });

  await prisma.notification.create({
    data: {
      userId: subAgentId,
      type: status === "SUSPENDED" ? "WARNING" : "SUCCESS",
      title: status === "SUSPENDED" ? "Account Paused by Main Agent" : "Account Re-enabled",
      message:
        status === "SUSPENDED"
          ? "Your sub-agent account has been temporarily paused by your main agent. Contact them for details."
          : "Your sub-agent account has been re-enabled by your main agent.",
      link: "/agent",
      read: false,
    },
  });

  return updated;
}
