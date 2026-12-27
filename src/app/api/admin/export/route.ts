import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { toCsv, toXlsx, toPdf, exportResponse, type ExportColumn } from "@/lib/exports";
import { normalizeOrderStatus, STATUS_META } from "@/lib/types";
import { orderCode, parseOrderCode } from "@/lib/utils";
import { fromPesewas } from "@/lib/storefront";

export const dynamic = "force-dynamic";

type ExportType = "orders" | "users" | "transactions" | "withdrawals" | "pricing";

const ORDER_COLUMNS: ExportColumn[] = [
  { key: "id", header: "Order ID", width: 14 },
  { key: "date", header: "Date & Time", width: 20 },
  { key: "userName", header: "User", width: 20 },
  { key: "userEmail", header: "Email", width: 26 },
  { key: "phone", header: "Phone Number", width: 16 },
  { key: "network", header: "Network", width: 18 },
  { key: "gb", header: "Data Size (GB)", width: 14 },
  { key: "amount", header: "Amount (GHS)", width: 14 },
  { key: "status", header: "Status", width: 22 },
  { key: "source", header: "Source", width: 12 },
  { key: "provider", header: "Provider", width: 14 },
  { key: "reference", header: "Provider Ref", width: 20 },
  { key: "completedAt", header: "Delivered At", width: 20 },
  { key: "failureReason", header: "Failure / Hold Reason", width: 34 },
];

const USER_COLUMNS: ExportColumn[] = [
  { key: "name", header: "Name", width: 22 },
  { key: "email", header: "Email", width: 28 },
  { key: "phone", header: "Phone Number", width: 16 },
  { key: "role", header: "Role", width: 12 },
  { key: "status", header: "Status", width: 16 },
  { key: "balance", header: "Main Balance (GHS)", width: 18 },
  { key: "orders", header: "Total Orders", width: 13 },
  { key: "lastLogin", header: "Last Login", width: 20 },
  { key: "createdAt", header: "Registered At", width: 20 },
];

const TX_COLUMNS: ExportColumn[] = [
  { key: "date", header: "Date & Time", width: 20 },
  { key: "userName", header: "User", width: 20 },
  { key: "userEmail", header: "Email", width: 26 },
  { key: "type", header: "Type", width: 16 },
  { key: "amount", header: "Amount (GHS)", width: 15 },
  { key: "status", header: "Status", width: 16 },
  { key: "reference", header: "Reference", width: 24 },
  { key: "note", header: "Note", width: 36 },
];

const WITHDRAWAL_COLUMNS: ExportColumn[] = [
  { key: "reference", header: "Reference", width: 18 },
  { key: "requestedAt", header: "Requested At", width: 20 },
  { key: "processedAt", header: "Processed At", width: 20 },
  { key: "userName", header: "Reseller", width: 20 },
  { key: "userEmail", header: "Email", width: 26 },
  { key: "storefront", header: "Storefront", width: 20 },
  { key: "network", header: "MoMo Network", width: 14 },
  { key: "phone", header: "MoMo Number", width: 16 },
  { key: "accountName", header: "Account Name", width: 22 },
  { key: "gross", header: "Gross (GHS)", width: 14 },
  { key: "fee", header: "Fee (GHS)", width: 12 },
  { key: "net", header: "Net Payout (GHS)", width: 16 },
  { key: "status", header: "Status", width: 14 },
  { key: "processedBy", header: "Processed By", width: 18 },
  { key: "adminNote", header: "Admin Note", width: 30 },
];

const PRICING_COLUMNS: ExportColumn[] = [
  { key: "profileName", header: "Profile Name", width: 22 },
  { key: "profileType", header: "Profile Type", width: 14 },
  { key: "active", header: "Active", width: 10 },
  { key: "isDefault", header: "Default", width: 10 },
  { key: "usersCount", header: "Users Assigned", width: 14 },
  { key: "gb", header: "Bundle Size (GB)", width: 16 },
  { key: "price", header: "Price (GHS)", width: 14 },
  { key: "pricePerGb", header: "Price / GB (GHS)", width: 16 },
  { key: "updatedAt", header: "Updated At", width: 20 },
];

const fmt = (d: Date | null | undefined) =>
  d ? d.toISOString().slice(0, 19).replace("T", " ") : "—";

function splitCsvParam(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && s !== "ALL");
}

function buildDateFilter(from: string | null, to: string | null): Record<string, Date> | undefined {
  const f: Record<string, Date> = {};
  if (from) {
    const d = new Date(from);
    if (!isNaN(d.getTime())) f.gte = d;
  }
  if (to) {
    const d = new Date(to);
    if (!isNaN(d.getTime())) f.lte = d;
  }
  return Object.keys(f).length > 0 ? f : undefined;
}

function dateLabelFromRange(from: string | null, to: string | null): string {
  if (from && to) return `${from.slice(0, 16).replace("T", " ")} to ${to.slice(0, 16).replace("T", " ")}`;
  if (from) return `From ${from.slice(0, 16).replace("T", " ")}`;
  if (to) return `Up to ${to.slice(0, 16).replace("T", " ")}`;
  return "All Time";
}

function pickColumns(allCols: ExportColumn[], rawColumns: string | null): ExportColumn[] {
  if (!rawColumns || !rawColumns.trim()) return allCols;
  const set = new Set(splitCsvParam(rawColumns));
  if (set.size === 0) return allCols;
  const filtered = allCols.filter((c) => set.has(c.key));
  return filtered.length > 0 ? filtered : allCols;
}

function parseFloatOpt(v: string | null): number | undefined {
  if (!v || !v.trim()) return undefined;
  const n = parseFloat(v);
  return isNaN(n) ? undefined : n;
}

function txStatusLabel(status: string): string {
  const s = (status || "").toUpperCase();
  if (s === "PENDING") return "Pending Approval";
  if (s === "APPROVED") return "Approved";
  if (s === "REJECTED") return "Rejected";
  return status;
}

export async function GET(request: NextRequest) {
  try {
    await requireStaff();
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get("type") ?? "orders") as ExportType;
    const isPreview = searchParams.get("preview") === "true";
    const format = (searchParams.get("format") ?? "xlsx") as "csv" | "xlsx" | "pdf";
    const includeSummary = searchParams.get("includeSummary") !== "false" && searchParams.get("includeSummary") !== "0";
    const rawColumns = searchParams.get("columns");

    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const q = searchParams.get("q")?.trim() || "";
    const statusParts = splitCsvParam(searchParams.get("status"));
    const networkParts = splitCsvParam(searchParams.get("network"));
    const roleParts = splitCsvParam(searchParams.get("role"));
    const txTypeParts = splitCsvParam(searchParams.get("txType"));
    const source = searchParams.get("source")?.trim() || "";
    const userId = searchParams.get("userId")?.trim() || "";
    const ids = splitCsvParam(searchParams.get("ids"));
    const minGb = parseFloatOpt(searchParams.get("minGb"));
    const maxGb = parseFloatOpt(searchParams.get("maxGb"));
    const minAmount = parseFloatOpt(searchParams.get("minAmount"));
    const maxAmount = parseFloatOpt(searchParams.get("maxAmount"));

    const dateStamp = new Date().toISOString().slice(0, 10);
    const dateRangeLabel = dateLabelFromRange(from, to);

    // ── 1. USERS ────────────────────────────────────────────────────────────────
    if (type === "users") {
      const where: Record<string, unknown> = {};
      if (ids.length > 0) where.id = { in: ids };
      if (statusParts.length === 1) where.status = statusParts[0];
      else if (statusParts.length > 1) where.status = { in: statusParts };
      if (roleParts.length === 1) where.role = roleParts[0];
      else if (roleParts.length > 1) where.role = { in: roleParts };
      const createdAt = buildDateFilter(from, to);
      if (createdAt) where.createdAt = createdAt;
      if (minAmount !== undefined || maxAmount !== undefined) {
        const bf: Record<string, number> = {};
        if (minAmount !== undefined) bf.gte = minAmount;
        if (maxAmount !== undefined) bf.lte = maxAmount;
        where.balance = bf;
      }
      if (q) {
        where.OR = [
          { name: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { phone: { contains: q } },
        ];
      }

      if (isPreview) {
        const [count, agg] = await Promise.all([
          prisma.user.count({ where }),
          prisma.user.aggregate({ where, _sum: { balance: true } }),
        ]);
        return NextResponse.json({
          count,
          metric2Label: "Combined Balance",
          metric2Value: `GHS ${(agg._sum.balance ?? 0).toFixed(2)}`,
          metric3Label: "Filter",
          metric3Value: roleParts.length ? roleParts.join(", ") : "All Roles",
        });
      }

      const users = await prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { orders: true } } },
        take: 25000,
      });

      const activeCols = pickColumns(USER_COLUMNS, rawColumns);
      const rows = users.map((u) => ({
        name: u.name,
        email: u.email,
        phone: String(u.phone ?? ""),
        role: u.role,
        status: u.status,
        balance: u.balance.toFixed(2),
        orders: u._count.orders,
        lastLogin: fmt(u.lastLoginAt),
        createdAt: fmt(u.createdAt),
      }));

      const filename = `admin-users-${dateStamp}`;
      if (format === "csv") return exportResponse(toCsv(rows, activeCols), "csv", filename);
      if (format === "pdf") return exportResponse(await toPdf("Toppify — Users", rows, activeCols), "pdf", filename);

      const roleMap: Record<string, { count: number; gb: number; amount: number }> = {};
      const statusMap: Record<string, { count: number; gb: number; amount: number }> = {};
      let totalBalance = 0;
      let totalOrders = 0;
      for (const u of users) {
        totalBalance += u.balance;
        totalOrders += u._count.orders;
        if (!roleMap[u.role]) roleMap[u.role] = { count: 0, gb: 0, amount: 0 };
        roleMap[u.role].count += 1;
        roleMap[u.role].gb += u._count.orders;
        roleMap[u.role].amount += u.balance;
        if (!statusMap[u.status]) statusMap[u.status] = { count: 0, gb: 0, amount: 0 };
        statusMap[u.status].count += 1;
        statusMap[u.status].gb += u._count.orders;
        statusMap[u.status].amount += u.balance;
      }

      const appliedFilters: Array<{ label: string; value: string }> = [];
      if (roleParts.length) appliedFilters.push({ label: "Roles", value: roleParts.join(", ") });
      if (statusParts.length) appliedFilters.push({ label: "Statuses", value: statusParts.join(", ") });
      if (q) appliedFilters.push({ label: "Search", value: q });
      if (minAmount !== undefined || maxAmount !== undefined) {
        appliedFilters.push({ label: "Balance (GHS)", value: `${minAmount ?? 0} to ${maxAmount ?? "Any"}` });
      }

      const buf = await toXlsx(rows, activeCols, "Users", {
        includeSummary,
        summaryMeta: includeSummary
          ? {
              totalOrders: users.length,
              totalGb: totalOrders,
              totalAmount: totalBalance,
              dateRangeLabel,
              filtersApplied: appliedFilters,
              networkBreakdown: roleMap,
              statusBreakdown: statusMap,
            }
          : undefined,
      });
      return exportResponse(buf, "xlsx", filename);
    }

    // ── 2. TRANSACTIONS / BILLING ───────────────────────────────────────────────
    if (type === "transactions") {
      const where: Record<string, unknown> = {};
      if (userId) where.userId = userId;
      if (statusParts.length === 1) where.status = statusParts[0];
      else if (statusParts.length > 1) where.status = { in: statusParts };
      if (txTypeParts.length === 1) where.type = txTypeParts[0];
      else if (txTypeParts.length > 1) where.type = { in: txTypeParts };
      const createdAt = buildDateFilter(from, to);
      if (createdAt) where.createdAt = createdAt;
      if (minAmount !== undefined || maxAmount !== undefined) {
        const af: Record<string, number> = {};
        if (minAmount !== undefined) af.gte = minAmount;
        if (maxAmount !== undefined) af.lte = maxAmount;
        where.amount = af;
      }
      if (q) {
        where.OR = [
          { reference: { contains: q, mode: "insensitive" } },
          { note: { contains: q, mode: "insensitive" } },
          { user: { is: { name: { contains: q, mode: "insensitive" } } } },
          { user: { is: { email: { contains: q, mode: "insensitive" } } } },
        ];
      }

      if (isPreview) {
        const [count, agg] = await Promise.all([
          prisma.walletTransaction.count({ where }),
          prisma.walletTransaction.aggregate({ where, _sum: { amount: true } }),
        ]);
        return NextResponse.json({
          count,
          metric2Label: "Total Value",
          metric2Value: `GHS ${(agg._sum.amount ?? 0).toFixed(2)}`,
          metric3Label: "Status",
          metric3Value: statusParts.length ? statusParts.map(txStatusLabel).join(", ") : "All",
        });
      }

      const txs = await prisma.walletTransaction.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: { user: { select: { name: true, email: true } } },
        take: 25000,
      });

      const activeCols = pickColumns(TX_COLUMNS, rawColumns);
      const rows = txs.map((t) => ({
        date: fmt(t.createdAt),
        userName: t.user.name,
        userEmail: t.user.email,
        type: t.type,
        amount: t.amount.toFixed(2),
        status: txStatusLabel(t.status),
        reference: t.reference || "—",
        note: t.note || "—",
      }));

      const filename = `admin-transactions-${dateStamp}`;
      if (format === "csv") return exportResponse(toCsv(rows, activeCols), "csv", filename);
      if (format === "pdf") return exportResponse(await toPdf("Toppify — Wallet Transactions", rows, activeCols), "pdf", filename);

      const typeMap: Record<string, { count: number; gb: number; amount: number }> = {};
      const statusMap: Record<string, { count: number; gb: number; amount: number }> = {};
      let totalAmt = 0;
      for (const t of txs) {
        totalAmt += t.amount;
        if (!typeMap[t.type]) typeMap[t.type] = { count: 0, gb: 0, amount: 0 };
        typeMap[t.type].count += 1;
        typeMap[t.type].amount += t.amount;
        const stLbl = txStatusLabel(t.status);
        if (!statusMap[stLbl]) statusMap[stLbl] = { count: 0, gb: 0, amount: 0 };
        statusMap[stLbl].count += 1;
        statusMap[stLbl].amount += t.amount;
      }

      const appliedFilters: Array<{ label: string; value: string }> = [];
      if (txTypeParts.length) appliedFilters.push({ label: "Types", value: txTypeParts.join(", ") });
      if (statusParts.length) appliedFilters.push({ label: "Statuses", value: statusParts.map(txStatusLabel).join(", ") });
      if (q) appliedFilters.push({ label: "Search", value: q });
      if (minAmount !== undefined || maxAmount !== undefined) {
        appliedFilters.push({ label: "Amount (GHS)", value: `${minAmount ?? 0} to ${maxAmount ?? "Any"}` });
      }

      const buf = await toXlsx(rows, activeCols, "Transactions", {
        includeSummary,
        summaryMeta: includeSummary
          ? {
              totalOrders: txs.length,
              totalGb: 0,
              totalAmount: totalAmt,
              dateRangeLabel,
              filtersApplied: appliedFilters,
              networkBreakdown: typeMap,
              statusBreakdown: statusMap,
            }
          : undefined,
      });
      return exportResponse(buf, "xlsx", filename);
    }

    // ── 3. STOREFRONT PAYOUTS / WITHDRAWALS ────────────────────────────────────
    if (type === "withdrawals") {
      const where: Record<string, unknown> = {};
      if (statusParts.length === 1) where.status = statusParts[0];
      else if (statusParts.length > 1) where.status = { in: statusParts };
      if (networkParts.length === 1) where.network = networkParts[0];
      else if (networkParts.length > 1) where.network = { in: networkParts };
      const requestedAt = buildDateFilter(from, to);
      if (requestedAt) where.requestedAt = requestedAt;
      if (minAmount !== undefined || maxAmount !== undefined) {
        const af: Record<string, number> = {};
        if (minAmount !== undefined) af.gte = Math.round(minAmount * 100);
        if (maxAmount !== undefined) af.lte = Math.round(maxAmount * 100);
        where.amount = af;
      }
      if (q) {
        where.OR = [
          { reference: { contains: q, mode: "insensitive" } },
          { momoNumber: { contains: q } },
          { accountName: { contains: q, mode: "insensitive" } },
          { user: { is: { name: { contains: q, mode: "insensitive" } } } },
          { user: { is: { email: { contains: q, mode: "insensitive" } } } },
        ];
      }

      if (isPreview) {
        const [count, agg] = await Promise.all([
          prisma.storefrontWithdrawal.count({ where }),
          prisma.storefrontWithdrawal.aggregate({ where, _sum: { amount: true, fee: true } }),
        ]);
        const grossGHS = fromPesewas(agg._sum.amount ?? 0);
        const feeGHS = fromPesewas(agg._sum.fee ?? 0);
        return NextResponse.json({
          count,
          metric2Label: "Gross Payouts",
          metric2Value: `GHS ${grossGHS.toFixed(2)}`,
          metric3Label: "Total Fees",
          metric3Value: `GHS ${feeGHS.toFixed(2)}`,
        });
      }

      const withdrawals = await prisma.storefrontWithdrawal.findMany({
        where,
        orderBy: { requestedAt: "desc" },
        include: {
          user: {
            select: {
              name: true,
              email: true,
              storefront: { select: { name: true, slug: true } },
            },
          },
        },
        take: 25000,
      });

      const activeCols = pickColumns(WITHDRAWAL_COLUMNS, rawColumns);
      const rows = withdrawals.map((w) => {
        const fee = w.fee ?? 100;
        const net = w.netAmount ?? Math.max(0, w.amount - fee);
        return {
          reference: w.reference ?? `CF-WD-${String(w.seq).padStart(5, "0")}`,
          requestedAt: fmt(w.requestedAt),
          processedAt: fmt(w.processedAt),
          userName: w.user.name,
          userEmail: w.user.email,
          storefront: w.user.storefront?.name || w.user.storefront?.slug || "—",
          network: w.network,
          phone: String(w.momoNumber || ""),
          accountName: w.accountName,
          gross: fromPesewas(w.amount).toFixed(2),
          fee: fromPesewas(fee).toFixed(2),
          net: fromPesewas(net).toFixed(2),
          status: txStatusLabel(w.status),
          processedBy: w.processedBy || "—",
          adminNote: w.adminNote || w.note || "—",
        };
      });

      const filename = `admin-storefront-payouts-${dateStamp}`;
      if (format === "csv") return exportResponse(toCsv(rows, activeCols), "csv", filename);
      if (format === "pdf") return exportResponse(await toPdf("Toppify — Storefront Payouts", rows, activeCols), "pdf", filename);

      const netMap: Record<string, { count: number; gb: number; amount: number }> = {};
      const statusMap: Record<string, { count: number; gb: number; amount: number }> = {};
      let totalGross = 0;
      for (const w of withdrawals) {
        const g = fromPesewas(w.amount);
        totalGross += g;
        if (!netMap[w.network]) netMap[w.network] = { count: 0, gb: 0, amount: 0 };
        netMap[w.network].count += 1;
        netMap[w.network].amount += g;
        const stLbl = txStatusLabel(w.status);
        if (!statusMap[stLbl]) statusMap[stLbl] = { count: 0, gb: 0, amount: 0 };
        statusMap[stLbl].count += 1;
        statusMap[stLbl].amount += g;
      }

      const appliedFilters: Array<{ label: string; value: string }> = [];
      if (networkParts.length) appliedFilters.push({ label: "MoMo Networks", value: networkParts.join(", ") });
      if (statusParts.length) appliedFilters.push({ label: "Statuses", value: statusParts.map(txStatusLabel).join(", ") });
      if (q) appliedFilters.push({ label: "Search", value: q });
      if (minAmount !== undefined || maxAmount !== undefined) {
        appliedFilters.push({ label: "Amount (GHS)", value: `${minAmount ?? 0} to ${maxAmount ?? "Any"}` });
      }

      const buf = await toXlsx(rows, activeCols, "Storefront Payouts", {
        includeSummary,
        summaryMeta: includeSummary
          ? {
              totalOrders: withdrawals.length,
              totalGb: 0,
              totalAmount: totalGross,
              dateRangeLabel,
              filtersApplied: appliedFilters,
              networkBreakdown: netMap,
              statusBreakdown: statusMap,
            }
          : undefined,
      });
      return exportResponse(buf, "xlsx", filename);
    }

    // ── 4. PRICING PROFILES ────────────────────────────────────────────────────
    if (type === "pricing") {
      const where: Record<string, unknown> = {};
      if (roleParts.length === 1) where.type = roleParts[0];
      else if (roleParts.length > 1) where.type = { in: roleParts };
      if (statusParts.length === 1) {
        if (statusParts[0] === "ACTIVE") where.active = true;
        else if (statusParts[0] === "INACTIVE") where.active = false;
      }
      if (q) {
        where.name = { contains: q, mode: "insensitive" };
      }

      const profiles = await prisma.pricingProfile.findMany({
        where,
        include: {
          tiers: { orderBy: { gbAmount: "asc" } },
          _count: { select: { users: true } },
        },
        orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      });

      // Flatten profile × tier rows with optional GB/price filters
      const flatRows: Array<{
        profileName: string;
        profileType: string;
        active: string;
        isDefault: string;
        usersCount: number;
        gbNum: number;
        gb: string;
        priceNum: number;
        price: string;
        pricePerGb: string;
        updatedAt: string;
      }> = [];

      for (const p of profiles) {
        if (p.tiers.length === 0) {
          flatRows.push({
            profileName: p.name,
            profileType: p.type,
            active: p.active ? "Yes" : "No",
            isDefault: p.isDefault ? "Yes" : "No",
            usersCount: p._count.users,
            gbNum: 0,
            gb: "—",
            priceNum: 0,
            price: "—",
            pricePerGb: "—",
            updatedAt: fmt(p.updatedAt),
          });
        } else {
          for (const t of p.tiers) {
            if (minGb !== undefined && t.gbAmount < minGb) continue;
            if (maxGb !== undefined && t.gbAmount > maxGb) continue;
            if (minAmount !== undefined && t.priceGHS < minAmount) continue;
            if (maxAmount !== undefined && t.priceGHS > maxAmount) continue;
            flatRows.push({
              profileName: p.name,
              profileType: p.type,
              active: p.active ? "Yes" : "No",
              isDefault: p.isDefault ? "Yes" : "No",
              usersCount: p._count.users,
              gbNum: t.gbAmount,
              gb: `${t.gbAmount} GB`,
              priceNum: t.priceGHS,
              price: t.priceGHS.toFixed(2),
              pricePerGb: t.gbAmount > 0 ? (t.priceGHS / t.gbAmount).toFixed(2) : "—",
              updatedAt: fmt(p.updatedAt),
            });
          }
        }
      }

      if (isPreview) {
        const usersAssigned = profiles.reduce((s, p) => s + p._count.users, 0);
        return NextResponse.json({
          count: flatRows.length,
          metric2Label: "Profiles",
          metric2Value: String(profiles.length),
          metric3Label: "Users Assigned",
          metric3Value: String(usersAssigned),
        });
      }

      const activeCols = pickColumns(PRICING_COLUMNS, rawColumns);
      const filename = `admin-pricing-profiles-${dateStamp}`;
      if (format === "csv") return exportResponse(toCsv(flatRows, activeCols), "csv", filename);
      if (format === "pdf") return exportResponse(await toPdf("Toppify — Pricing Profiles", flatRows, activeCols), "pdf", filename);

      const typeMap: Record<string, { count: number; gb: number; amount: number }> = {};
      for (const r of flatRows) {
        if (!typeMap[r.profileType]) typeMap[r.profileType] = { count: 0, gb: 0, amount: 0 };
        typeMap[r.profileType].count += 1;
        typeMap[r.profileType].gb += r.gbNum;
        typeMap[r.profileType].amount += r.priceNum;
      }

      const appliedFilters: Array<{ label: string; value: string }> = [];
      if (roleParts.length) appliedFilters.push({ label: "Profile Types", value: roleParts.join(", ") });
      if (statusParts.length) appliedFilters.push({ label: "Status", value: statusParts.join(", ") });
      if (q) appliedFilters.push({ label: "Search", value: q });
      if (minGb !== undefined || maxGb !== undefined) {
        appliedFilters.push({ label: "Bundle Size (GB)", value: `${minGb ?? 0} to ${maxGb ?? "Any"} GB` });
      }
      if (minAmount !== undefined || maxAmount !== undefined) {
        appliedFilters.push({ label: "Price (GHS)", value: `${minAmount ?? 0} to ${maxAmount ?? "Any"}` });
      }

      const buf = await toXlsx(flatRows, activeCols, "Pricing Profiles", {
        includeSummary,
        summaryMeta: includeSummary
          ? {
              totalOrders: flatRows.length,
              totalGb: flatRows.reduce((s, r) => s + r.gbNum, 0),
              totalAmount: flatRows.reduce((s, r) => s + r.priceNum, 0),
              dateRangeLabel: `${profiles.length} profiles`,
              filtersApplied: appliedFilters,
              networkBreakdown: typeMap,
            }
          : undefined,
      });
      return exportResponse(buf, "xlsx", filename);
    }

    // ── 5. ORDERS (default) ────────────────────────────────────────────────────
    const where: Record<string, unknown> = {};
    if (userId) where.userId = userId;
    if (statusParts.length === 1) where.status = normalizeOrderStatus(statusParts[0]);
    else if (statusParts.length > 1) where.status = { in: statusParts.map(normalizeOrderStatus) };
    if (networkParts.length === 1) where.network = networkParts[0];
    else if (networkParts.length > 1) where.network = { in: networkParts };
    if (source && source !== "ALL") {
      if (source === "API") where.source = "API";
      else if (source === "STOREFRONT") where.storefrontOrder = { isNot: null };
      else if (source === "WEB") where.source = { not: "API" };
    }
    const createdAt = buildDateFilter(from, to);
    if (createdAt) where.createdAt = createdAt;
    if (minGb !== undefined || maxGb !== undefined) {
      const gf: Record<string, number> = {};
      if (minGb !== undefined) gf.gte = minGb;
      if (maxGb !== undefined) gf.lte = maxGb;
      where.gbAmount = gf;
    }
    if (minAmount !== undefined || maxAmount !== undefined) {
      const af: Record<string, number> = {};
      if (minAmount !== undefined) af.gte = minAmount;
      if (maxAmount !== undefined) af.lte = maxAmount;
      where.amount = af;
    }
    if (q) {
      const parsedId = parseOrderCode(q);
      const idMatch = q.match(/^(?:ORD-|API-|CT-)?0*(\d+)$/i);
      const orConditions: any[] = [
        { phoneNumber: { contains: q } },
        { providerReference: { contains: q, mode: "insensitive" } },
        { user: { is: { name: { contains: q, mode: "insensitive" } } } },
        { user: { is: { email: { contains: q, mode: "insensitive" } } } },
      ];
      if (parsedId !== null && parsedId < 2147483647) orConditions.push({ id: parsedId });
      else if (idMatch && Number(idMatch[1]) < 2147483647) orConditions.push({ id: Number(idMatch[1]) });
      where.OR = orConditions;
    }

    if (isPreview) {
      const [count, agg] = await Promise.all([
        prisma.order.count({ where }),
        prisma.order.aggregate({ where, _sum: { gbAmount: true, amount: true } }),
      ]);
      return NextResponse.json({
        count,
        metric2Label: "Total Volume",
        metric2Value: `${(agg._sum.gbAmount ?? 0).toFixed(1)} GB`,
        metric3Label: "Total Value",
        metric3Value: `GHS ${(agg._sum.amount ?? 0).toFixed(2)}`,
      });
    }

    const orders = await prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true, email: true } } },
      take: 25000,
    });

    const activeCols = pickColumns(ORDER_COLUMNS, rawColumns);
    const rows = orders.map((o) => ({
      id: orderCode(o.id),
      date: fmt(o.createdAt),
      userName: o.user.name,
      userEmail: o.user.email,
      phone: String(o.phoneNumber || ""),
      network: o.network,
      gb: `${o.gbAmount} GB`,
      amount: o.amount.toFixed(2),
      status: STATUS_META[o.status]?.label ?? o.status,
      source: o.source || "WEB",
      provider: o.provider || "—",
      reference: o.providerReference || "—",
      completedAt: fmt(o.completedAt ?? (o.status === "SUCCESS" ? o.updatedAt : null)),
      failureReason: o.failureReason || "—",
    }));

    const filename = `admin-orders-${dateStamp}`;
    if (format === "csv") return exportResponse(toCsv(rows, activeCols), "csv", filename);
    if (format === "pdf") return exportResponse(await toPdf("Toppify — Admin Orders", rows, activeCols), "pdf", filename);

    const netMap: Record<string, { count: number; gb: number; amount: number }> = {};
    const statusMap: Record<string, { count: number; gb: number; amount: number }> = {};
    let totalGb = 0;
    let totalAmt = 0;
    for (const o of orders) {
      totalGb += o.gbAmount;
      totalAmt += o.amount;
      if (!netMap[o.network]) netMap[o.network] = { count: 0, gb: 0, amount: 0 };
      netMap[o.network].count += 1;
      netMap[o.network].gb += o.gbAmount;
      netMap[o.network].amount += o.amount;
      const stLbl = STATUS_META[o.status]?.label ?? o.status;
      if (!statusMap[stLbl]) statusMap[stLbl] = { count: 0, gb: 0, amount: 0 };
      statusMap[stLbl].count += 1;
      statusMap[stLbl].gb += o.gbAmount;
      statusMap[stLbl].amount += o.amount;
    }

    const appliedFilters: Array<{ label: string; value: string }> = [];
    if (networkParts.length) appliedFilters.push({ label: "Networks", value: networkParts.join(", ") });
    if (statusParts.length) {
      appliedFilters.push({
        label: "Statuses",
        value: statusParts.map((s) => STATUS_META[normalizeOrderStatus(s)]?.label ?? s).join(", "),
      });
    }
    if (source && source !== "ALL") appliedFilters.push({ label: "Source", value: source });
    if (q) appliedFilters.push({ label: "Search", value: q });
    if (minGb !== undefined || maxGb !== undefined) {
      appliedFilters.push({ label: "Volume (GB)", value: `${minGb ?? 0} to ${maxGb ?? "Any"} GB` });
    }
    if (minAmount !== undefined || maxAmount !== undefined) {
      appliedFilters.push({ label: "Amount (GHS)", value: `${minAmount ?? 0} to ${maxAmount ?? "Any"}` });
    }

    const buf = await toXlsx(rows, activeCols, "Orders", {
      includeSummary,
      summaryMeta: includeSummary
        ? {
            totalOrders: orders.length,
            totalGb,
            totalAmount: totalAmt,
            dateRangeLabel,
            filtersApplied: appliedFilters,
            networkBreakdown: netMap,
            statusBreakdown: statusMap,
          }
        : undefined,
    });
    return exportResponse(buf, "xlsx", filename);
  } catch (err) {
    return handleRouteError(err);
  }
}
