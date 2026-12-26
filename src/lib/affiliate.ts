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

  const [storefront, storefrontWallet, tierGroups] = await Promise.all([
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

  const { getWithdrawalSettings, computeWithdrawalFee } = await import("@/lib/withdrawal-settings");
  const wdSettings = await getWithdrawalSettings();

  if (input.payoutMethod === "MOMO") {
    if (!wdSettings.enabled) {
      throw new Error("Withdrawals are currently disabled by the administrator.");
    }
    if (amount < wdSettings.minWithdrawalGHS) {
      throw new Error(`Minimum MoMo withdrawal is GHS ${wdSettings.minWithdrawalGHS.toFixed(2)}.`);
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

      const feeInfo = computeWithdrawalFee(amount, wdSettings);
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
 * Fetch the agent's wholesale price sheet and configured sub-agent markup.
 */
export async function getAgentAffiliatePricingSheet(userId: string) {
  const packages = await prisma.dataPackage.findMany({
    where: { active: true },
    orderBy: [{ network: "asc" }, { gbAmount: "asc" }],
  });

  const customPrices = await prisma.affiliatePackagePrice.findMany({
    where: { agentId: userId },
  });

  const priceMap = new Map(customPrices.map((cp) => [cp.packageId, cp.priceGHS]));

  const pricingSheet = await Promise.all(
    packages.map(async (pkg) => {
      // What the agent themselves pays for this package
      const agentCost = await resolveUserWholesalePrice(userId, pkg);
      const configuredPrice = priceMap.get(pkg.id) ?? null;
      const subAgentWholesalePrice = configuredPrice ?? agentCost;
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
        isCustomized: configuredPrice !== null,
      };
    })
  );

  return pricingSheet;
}

/**
 * Save custom wholesale pricing for direct sub-agents.
 */
export async function saveAgentAffiliatePricingSheet(
  userId: string,
  prices: Array<{ packageId: string; priceGHS: number }>
) {
  const results: any[] = [];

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

    const upserted = await prisma.affiliatePackagePrice.upsert({
      where: {
        agentId_packageId: {
          agentId: userId,
          packageId: item.packageId,
        },
      },
      update: {
        priceGHS: safePrice,
      },
      create: {
        agentId: userId,
        packageId: item.packageId,
        priceGHS: safePrice,
      },
    });

    results.push(upserted);
  }

  return results;
}
