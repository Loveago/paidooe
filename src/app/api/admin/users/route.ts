import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { createUserSchema } from "@/lib/validation";
import { recordAudit } from "@/lib/audit";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { parsePageSize } from "@/lib/pagination";

const MAX_AFFILIATE_DEPTH = 10;

function computeAffiliateLevels(
  relations: Array<{ id: string; referredById: string | null }>
): Map<string, { affiliateLevel: number; affiliateLevelLabel: string; isSubAgent: boolean }> {
  const parentMap = new Map<string, string | null>();
  for (const r of relations) {
    parentMap.set(r.id, r.referredById);
  }

  const levelMap = new Map<
    string,
    { affiliateLevel: number; affiliateLevelLabel: string; isSubAgent: boolean }
  >();

  for (const r of relations) {
    let depth = 0;
    let currentParentId = r.referredById;
    const visited = new Set<string>([r.id]);

    while (currentParentId && depth < MAX_AFFILIATE_DEPTH) {
      if (visited.has(currentParentId)) break;
      visited.add(currentParentId);
      depth += 1;
      currentParentId = parentMap.get(currentParentId) ?? null;
    }

    const label =
      depth === 0
        ? "Main Agent"
        : depth === 1
        ? "Sub-Agent L1"
        : depth === 2
        ? "Sub-Agent L2"
        : depth === 3
        ? "Sub-Agent L3"
        : `Sub-Agent L${depth}`;

    levelMap.set(r.id, {
      affiliateLevel: depth,
      affiliateLevelLabel: label,
      isSubAgent: depth > 0,
    });
  }

  return levelMap;
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get("page") ?? 1));
    const pageSize = parsePageSize(searchParams.get("pageSize"), 20);
    const role = searchParams.get("role");
    const status = searchParams.get("status");
    const balance = searchParams.get("balance");
    const pricingProfileId = searchParams.get("pricingProfileId");
    const hasOrders = searchParams.get("hasOrders");
    const hasSignupCode = searchParams.get("hasSignupCode");
    const registrationPayment = searchParams.get("registrationPayment");
    const affiliateLevelFilter = searchParams.get("affiliateLevel");
    const hasStorefront = searchParams.get("hasStorefront");
    const purchaseActivity = (searchParams.get("purchaseActivity") || "").toLowerCase();
    const purchaseDaysRaw = parseInt(searchParams.get("purchaseDays") || "", 10);
    const sortBy = searchParams.get("sortBy") || "newest";
    const q = searchParams.get("q");
    const idsParam = searchParams.get("ids");

    if (idsParam) {
      const ids = Array.from(
        new Set(
          idsParam
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean)
        )
      ).slice(0, 200);

      if (ids.length === 0) {
        return NextResponse.json({ data: [], total: 0, page: 1, pageSize: 0, pages: 1 });
      }

      const users = await prisma.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true, email: true, phone: true, username: true },
      });

      return NextResponse.json({
        data: users,
        total: users.length,
        page: 1,
        pageSize: users.length,
        pages: 1,
      });
    }

    const allRelations = await prisma.user.findMany({
      select: { id: true, referredById: true },
    });
    const affiliateLevelMap = computeAffiliateLevels(allRelations);

    const where: Record<string, unknown> = {};
    if (role) where.role = role;
    if (status) where.status = status;
    if (pricingProfileId) where.pricingProfileId = pricingProfileId;

    if (affiliateLevelFilter) {
      const normalized = affiliateLevelFilter.toUpperCase();
      const matchingIds: string[] = [];
      for (const [id, info] of affiliateLevelMap.entries()) {
        if (normalized === "MAIN" && info.affiliateLevel === 0) {
          matchingIds.push(id);
        } else if (normalized === "L1" && info.affiliateLevel === 1) {
          matchingIds.push(id);
        } else if (normalized === "L2" && info.affiliateLevel === 2) {
          matchingIds.push(id);
        } else if (normalized === "L3" && info.affiliateLevel === 3) {
          matchingIds.push(id);
        } else if (normalized === "SUB" && info.isSubAgent) {
          matchingIds.push(id);
        }
      }
      if (["MAIN", "L1", "L2", "L3", "SUB"].includes(normalized)) {
        where.id = { in: matchingIds };
      }
    }

    if (balance === "zero") {
      where.balance = { equals: 0 };
    } else if (balance === "positive") {
      where.balance = { gt: 0 };
    } else if (balance === "low") {
      where.balance = { gt: 0, lte: 10 };
    } else if (balance === "negative") {
      where.balance = { lt: 0 };
    }

    if (hasOrders === "yes") {
      where.orders = { some: {} };
    } else if (hasOrders === "no") {
      where.orders = { none: {} };
    }

    if (
      (purchaseActivity === "active" || purchaseActivity === "inactive") &&
      Number.isFinite(purchaseDaysRaw) &&
      purchaseDaysRaw >= 1
    ) {
      const clampedDays = Math.min(3650, purchaseDaysRaw);
      const cutoff = new Date(Date.now() - clampedDays * 24 * 60 * 60 * 1000);
      const purchaseCond = {
        isSandbox: false,
        status: { notIn: ["CANCELLED", "REFUNDED", "FAILED_REFUNDED"] },
        createdAt: { gte: cutoff },
      };
      const existingAnd = Array.isArray(where.AND) ? (where.AND as Record<string, unknown>[]) : [];
      existingAnd.push(
        purchaseActivity === "active"
          ? { orders: { some: purchaseCond } }
          : { orders: { none: purchaseCond } }
      );
      where.AND = existingAnd;
    }

    if (hasStorefront === "yes") {
      where.storefront = { isNot: null };
    } else if (hasStorefront === "no") {
      where.storefront = null;
    }

    if (hasSignupCode === "yes") {
      where.signupCodeUsage = { isNot: null };
    } else if (hasSignupCode === "no") {
      where.signupCodeUsage = null;
    }

    if (registrationPayment === "paid") {
      where.walletTransactions = { some: { type: "SIGNUP_FEE", status: "APPROVED" } };
    } else if (registrationPayment === "pending") {
      where.walletTransactions = { some: { type: "SIGNUP_FEE", status: "PENDING" } };
    } else if (registrationPayment === "exempt") {
      where.walletTransactions = { none: { type: "SIGNUP_FEE" } };
    }

    if (q) {
      const cleaned = q.trim().replace(/^@+/, "");
      if (cleaned) {
        where.OR = [
          { email: { contains: cleaned, mode: "insensitive" } },
          { name: { contains: cleaned, mode: "insensitive" } },
          { firstName: { contains: cleaned, mode: "insensitive" } },
          { lastName: { contains: cleaned, mode: "insensitive" } },
          { username: { contains: cleaned, mode: "insensitive" } },
          { affiliateCode: { contains: cleaned, mode: "insensitive" } },
          { phone: { contains: cleaned, mode: "insensitive" } },
          { whatsappNumber: { contains: cleaned, mode: "insensitive" } },
          { walletTransactions: { some: { type: "SIGNUP_FEE", reference: { contains: cleaned, mode: "insensitive" } } } },
        ];
      }
    }

    const orderBy: Record<string, unknown> =
      sortBy === "oldest"
        ? { createdAt: "asc" }
        : sortBy === "balance_desc"
        ? { balance: "desc" }
        : sortBy === "balance_asc"
        ? { balance: "asc" }
        : sortBy === "orders_desc"
        ? { orders: { _count: "desc" } }
        : sortBy === "name_asc"
        ? { name: "asc" }
        : { createdAt: "desc" };

    const [data, total, awaitingPaymentCount, zeroBalanceCount, frozenCount, activeCount, paidRegistrationCount] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          name: true,
          firstName: true,
          lastName: true,
          username: true,
          email: true,
          role: true,
          status: true,
          balance: true,
          phone: true,
          whatsappNumber: true,
          pricingProfileId: true,
          lastLoginAt: true,
          createdAt: true,
          _count: { select: { orders: true } },
          signupCodeUsage: {
            select: {
              signupCode: { select: { code: true } },
              usedAt: true,
            },
          },
          walletTransactions: {
            where: { type: "SIGNUP_FEE" },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              id: true,
              reference: true,
              amount: true,
              status: true,
              note: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
      }),
      prisma.user.count({ where }),
      prisma.user.count({ where: { status: "PENDING_PAYMENT" } }),
      prisma.user.count({ where: { balance: 0 } }),
      prisma.user.count({ where: { status: "FROZEN" } }),
      prisma.user.count({ where: { status: "ACTIVE" } }),
      prisma.walletTransaction.count({ where: { type: "SIGNUP_FEE", status: "APPROVED" } }),
    ]);

    const users = data.map((u) => {
      const regTx = u.walletTransactions?.[0] ?? null;
      const levelInfo = affiliateLevelMap.get(u.id) ?? {
        affiliateLevel: 0,
        affiliateLevelLabel: "Main Agent",
        isSubAgent: false,
      };
      return {
        id: u.id,
        name: u.name,
        username: u.username ? u.username.slice(0, 15) : null,
        email: u.email,
        role: u.role,
        status: u.status,
        balance: u.balance,
        phone: u.phone,
        whatsappNumber: u.whatsappNumber,
        pricingProfileId: u.pricingProfileId,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        _count: u._count,
        signupCodeUsage: u.signupCodeUsage,
        affiliateLevel: levelInfo.affiliateLevel,
        affiliateLevelLabel: levelInfo.affiliateLevelLabel,
        isSubAgent: levelInfo.isSubAgent,
        registrationPayment: regTx
          ? {
              id: regTx.id,
              reference: regTx.reference,
              amount: regTx.amount,
              status: regTx.status,
              note: regTx.note,
              paidAt: regTx.status === "APPROVED" ? regTx.updatedAt : null,
              createdAt: regTx.createdAt,
            }
          : null,
      };
    });

    return NextResponse.json({
      data: users,
      total,
      page,
      pageSize,
      pages: Math.ceil(total / pageSize),
      counts: {
        total,
        awaitingPayment: awaitingPaymentCount,
        zeroBalance: zeroBalanceCount,
        frozen: frozenCount,
        active: activeCount,
        paidRegistration: paidRegistrationCount,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await requireAdmin();
    const body = await request.json();
    const input = createUserSchema.parse(body);

    const email = input.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return apiError(409, "A user with this email already exists");

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email,
        passwordHash,
        role: input.role,
        balance: input.balance,
        pricingProfileId: input.pricingProfileId || null,
      },
    });

    await recordAudit({
      userId: actor.id,
      actorLabel: actor.email,
      action: "user.create",
      target: `user:${user.id}`,
      newValue: JSON.stringify({ email, role: input.role, balance: input.balance }),
    });

    return NextResponse.json({ user: { id: user.id, email: user.email, role: user.role } });
  } catch (err) {
    return handleRouteError(err);
  }
}
