import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";
import { changeOrderStatus, bulkChangeOrderStatus } from "@/lib/orders";
import { orderStatusChangeSchema, bulkStatusSchema } from "@/lib/validation";
import { recordAudit } from "@/lib/audit";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { normalizeOrderStatus } from "@/lib/types";
import { parseOrderCode } from "@/lib/utils";
import { parsePageSize } from "@/lib/pagination";

export async function GET(request: NextRequest) {
  try {
    await requireStaff();

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get("page") ?? 1));
    const pageSize = parsePageSize(searchParams.get("pageSize"), 20);
    const status = searchParams.get("status");
    const network = searchParams.get("network");
    const q = searchParams.get("q");
    const source = searchParams.get("source"); // WEB | API | STOREFRONT
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const promoFilter = (searchParams.get("promoFilter") || "").toUpperCase();

    const where: Record<string, unknown> = {};
    if (status) where.status = normalizeOrderStatus(status);
    if (network) where.network = network;
    if (source) where.source = source;
    if (from || to) {
      const createdAt: Record<string, Date> = {};
      if (from) createdAt.gte = new Date(from);
      if (to) createdAt.lte = new Date(to);
      where.createdAt = createdAt;
    }

    if (promoFilter) {
      const codeWhere: Record<string, unknown> = { orderId: { not: null } };
      if (promoFilter === "ADMIN_PROMO") {
        codeWhere.storefrontId = null;
      } else if (promoFilter === "CUSTOMER_PROMO") {
        codeWhere.storefrontId = { not: null };
      } else if (promoFilter === "SPIN_ADMIN") {
        codeWhere.source = "SPIN";
        codeWhere.storefrontId = null;
      } else if (promoFilter === "SPIN_CUSTOMER") {
        codeWhere.source = "SPIN";
        codeWhere.storefrontId = { not: null };
      } else if (promoFilter === "CODE_ADMIN") {
        codeWhere.source = "ADMIN";
        codeWhere.storefrontId = null;
      } else if (promoFilter === "CODE_CUSTOMER") {
        codeWhere.source = "ADMIN";
        codeWhere.storefrontId = { not: null };
      }

      const matchingCodes = await prisma.freeDataCode.findMany({
        where: codeWhere,
        select: { orderId: true },
      });
      const promoOrderIds = matchingCodes
        .map((c) => c.orderId)
        .filter((id): id is number => typeof id === "number" && id > 0);
      where.id = { in: promoOrderIds.length > 0 ? promoOrderIds : [-1] };
    }
    if (q) {
      const trimmed = q.trim();
      const parsedId = parseOrderCode(trimmed);
      const idMatch = trimmed.match(/^(?:CT-|ORD-|API-)?0*(\d+)$/i);
      const isCtPrefixOnly = /^ct-?$/i.test(trimmed);

      if (!isCtPrefixOnly) {
        const orConditions: any[] = [
          { phoneNumber: { contains: trimmed, mode: "insensitive" } },
          { externalReference: { contains: trimmed, mode: "insensitive" } },
          { providerReference: { contains: trimmed, mode: "insensitive" } },
          { failureReason: { contains: trimmed, mode: "insensitive" } },
          { apiLogs: { some: { errorMessage: { contains: trimmed, mode: "insensitive" } } } },
          { batch: { is: { batchCode: { contains: trimmed, mode: "insensitive" } } } },
          { user: { is: { email: { contains: trimmed, mode: "insensitive" } } } },
          { user: { is: { name: { contains: trimmed, mode: "insensitive" } } } },
          { user: { is: { username: { contains: trimmed, mode: "insensitive" } } } },
          { storefrontOrder: { is: { paymentReference: { contains: trimmed, mode: "insensitive" } } } },
          { storefrontOrder: { is: { storefront: { is: { name: { contains: trimmed, mode: "insensitive" } } } } } },
        ];
        if (parsedId && parsedId > 0 && parsedId < 2147483647) {
          orConditions.push({ id: parsedId });
        } else if (idMatch && Number(idMatch[1]) > 0 && Number(idMatch[1]) < 2147483647) {
          orConditions.push({ id: Number(idMatch[1]) });
        }
        where.OR = orConditions;
      }
    }

    const [data, total] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          user: { select: { name: true, email: true } },
          batch: { select: { batchCode: true } },
          apiCredential: { select: { name: true, keyPrefix: true } },
          storefrontOrder: {
            select: {
              seq: true,
              paymentReference: true,
              productCost: true,
              sellingPrice: true,
              storefront: { select: { name: true, slug: true } },
            },
          },
          affiliateCommissions: {
            orderBy: { agentCost: "asc" },
            take: 1,
            select: {
              agentCost: true,
            },
          },
        },
      }),
      prisma.order.count({ where }),
    ]);

    // On-demand sync for in-flight Tskconnect orders on this page (throttled to 120s and poller enabled)
    const pollerSetting = await prisma.systemSetting.findUnique({
      where: { key: "provider_sync_poller_enabled" },
    });
    const pollerEnabled = pollerSetting?.value !== "false";

    if (pollerEnabled) {
      const inFlightTskconnect = data.filter(
        (o) =>
          (o.status === "PENDING" || o.status === "PROCESSING") &&
          o.providerReference?.startsWith("TSKCONNECT:") &&
          Date.now() - new Date(o.updatedAt).getTime() > 120000
      );

      if (inFlightTskconnect.length > 0) {
        try {
          const { syncTskconnectOrder } = await import("@/lib/provider-apis/router");
          await Promise.allSettled(
            inFlightTskconnect.slice(0, 5).map(async (o) => {
              const res = await syncTskconnectOrder(o, "Admin Orders View Sync");
              if (res.changed && res.newStatus) {
                o.status = res.newStatus;
              }
            })
          );
        } catch (syncErr) {
          console.error("Admin on-demand orders sync error:", syncErr);
        }
      }
    }

    const orderIds = data.map((o) => o.id);
    const freeCodes =
      orderIds.length > 0
        ? await prisma.freeDataCode.findMany({
            where: { orderId: { in: orderIds } },
            select: {
              orderId: true,
              code: true,
              source: true,
              storefrontId: true,
            },
          })
        : [];
    const freeCodeByOrderId = new Map<
      number,
      {
        code: string;
        source: string;
        origin: "ADMIN" | "CUSTOMER";
        label: string;
      }
    >();
    for (const fc of freeCodes) {
      if (!fc.orderId) continue;
      const isSpin = fc.source === "SPIN";
      const isCustomer = Boolean(fc.storefrontId);
      freeCodeByOrderId.set(fc.orderId, {
        code: fc.code,
        source: fc.source,
        origin: isCustomer ? "CUSTOMER" : "ADMIN",
        label: `${isSpin ? "Spin & Win" : "Free Code"} · ${isCustomer ? "Customer" : "Admin"}`,
      });
    }

    const formatted = data.map((o) => {
      const adminAmount =
        o.affiliateCommissions && o.affiliateCommissions.length > 0
          ? o.affiliateCommissions[0].agentCost
          : o.storefrontOrder && o.storefrontOrder.productCost > 0
            ? o.storefrontOrder.productCost / 100
            : o.amount;
      return {
        ...o,
        amount: adminAmount,
        rawAmount: o.amount,
        adminAmount,
        freeDataMeta: freeCodeByOrderId.get(o.id) ?? null,
      };
    });

    return NextResponse.json({
      data: formatted,
      total,
      page,
      pageSize,
      pages: Math.ceil(total / pageSize),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const actor = await requireStaff();
    const body = await request.json();

    // Bulk status change
    if (Array.isArray(body.orderIds)) {
      const input = bulkStatusSchema.parse(body);
      const result = await bulkChangeOrderStatus(
        input.orderIds,
        input.status,
        input.reason ?? null,
        { id: actor.id, label: actor.email },
        { force: input.force ?? true }
      );
      await recordAudit({
        userId: actor.id,
        actorLabel: actor.email,
        action: "order.bulk_status",
        target: `orders:${input.orderIds.join(",")}`,
        newValue: JSON.stringify({ status: input.status, ...result }),
      });
      return NextResponse.json({ ok: true, ...result });
    }

    // Single status change
    const input = orderStatusChangeSchema.parse(body);
    const id = Number(body.id);
    if (!id) return apiError(400, "Order id is required");

    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) return apiError(404, "Order not found");

    const result = await changeOrderStatus(
      id,
      input.status,
      input.reason ?? null,
      { id: actor.id, label: actor.email },
      { force: input.force ?? true }
    );

    // Override transitions (e.g. SUCCESS -> REFUNDED) need explicit confirmation
    if (!result.changed && result.override) {
      return NextResponse.json(
        {
          error: "OVERRIDE_REQUIRED",
          message: `This transition requires admin override confirmation.`,
        },
        { status: 409 }
      );
    }

    await recordAudit({
      userId: actor.id,
      actorLabel: actor.email,
      action: "order.status_change",
      target: `order:${id}`,
      previousValue: JSON.stringify({ status: order.status }),
      newValue: JSON.stringify({ status: input.status, reason: input.reason, override: result.override ?? false }),
    });

    return NextResponse.json({ ok: true, changed: result.changed, override: result.override ?? false });
  } catch (err) {
    return handleRouteError(err);
  }
}
