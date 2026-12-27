import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleRouteError } from "@/lib/api-helpers";
import { sanitizeCustomerRefundNote } from "@/lib/types";
import { orderCode } from "@/lib/utils";

export const dynamic = "force-dynamic";

function formatSqlDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser();
    const sp = req.nextUrl.searchParams;

    const fromRaw = (sp.get("from") || "").trim();
    const toRaw = (sp.get("to") || "").trim();
    const dateLabel = (sp.get("dateLabel") || "All Time").trim();
    const network = (sp.get("network") || "").trim().toUpperCase();
    const status = (sp.get("status") || "").trim().toUpperCase();

    const where: any = { userId: user.id };

    if (network && network !== "ALL") {
      where.network = network;
    }

    if (status && status !== "ALL") {
      where.status = status;
    }

    if (fromRaw || toRaw) {
      where.createdAt = {};
      if (fromRaw) {
        const d = new Date(fromRaw);
        if (!Number.isNaN(d.getTime())) where.createdAt.gte = d;
      }
      if (toRaw) {
        const d = new Date(toRaw);
        if (!Number.isNaN(d.getTime())) where.createdAt.lte = d;
      }
      if (Object.keys(where.createdAt).length === 0) {
        delete where.createdAt;
      }
    }

    const orders = await prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        phoneNumber: true,
        network: true,
        gbAmount: true,
        amount: true,
        status: true,
        source: true,
        failureReason: true,
        completedAt: true,
        createdAt: true,
        batch: { select: { batchCode: true } },
      },
      take: 20000,
    });

    // Aggregate stats
    const totalCount = orders.length;
    let totalGb = 0;
    let totalAmount = 0;
    const byNetwork = new Map<string, { count: number; gb: number; amount: number }>();
    const byStatus = new Map<string, { count: number; gb: number; amount: number }>();

    for (const o of orders) {
      const gb = Number(o.gbAmount || 0);
      const amt = Number(o.amount || 0);
      totalGb += gb;
      totalAmount += amt;

      const netKey = o.network || "UNKNOWN";
      const netAgg = byNetwork.get(netKey) || { count: 0, gb: 0, amount: 0 };
      netAgg.count += 1;
      netAgg.gb += gb;
      netAgg.amount += amt;
      byNetwork.set(netKey, netAgg);

      const stKey = o.status || "UNKNOWN";
      const stAgg = byStatus.get(stKey) || { count: 0, gb: 0, amount: 0 };
      stAgg.count += 1;
      stAgg.gb += gb;
      stAgg.amount += amt;
      byStatus.set(stKey, stAgg);
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = "Toppify";
    wb.created = new Date();

    // ── SHEET 1: Summary Overview ──────────────────────────────────────────────
    const summary = wb.addWorksheet("Summary Overview");
    summary.columns = [
      { width: 28 },
      { width: 22 },
      { width: 18 },
      { width: 22 },
    ];

    const titleRow = summary.addRow(["Toppify Orders Export Summary"]);
    titleRow.font = { size: 15, bold: true, color: { argb: "FF0F172A" } };
    summary.addRow([`Generated: ${new Date().toLocaleString("en-US")}`]).font = {
      size: 10,
      color: { argb: "FF64748B" },
    };
    summary.addRow([]);

    // Metric Header (#0F172A)
    const metricHeader = summary.addRow(["Metric", "Value"]);
    metricHeader.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });
    metricHeader.height = 22;

    const metrics: Array<[string, string | number]> = [
      ["Total Matching Orders", totalCount],
      ["Total Data Volume", `${totalGb.toFixed(2)} GB`],
      ["Total Amount", `GHS ${totalAmount.toFixed(2)}`],
      ["Date & Time Filter", dateLabel || "All Time"],
    ];
    for (const [k, v] of metrics) {
      const r = summary.addRow([k, v]);
      r.getCell(1).font = { bold: true, color: { argb: "FF1E293B" } };
      r.getCell(2).font = { color: { argb: "FF0F172A" } };
      r.eachCell((cell) => {
        cell.border = { bottom: { style: "thin", color: { argb: "FFE2E8F0" } } };
      });
    }

    summary.addRow([]);

    // Network Provider Header (#0284C7)
    const netHeader = summary.addRow([
      "Network Provider",
      "Orders Count",
      "Total GB",
      "Total Amount (GHS)",
    ]);
    netHeader.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0284C7" } };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });
    netHeader.height = 22;

    const netEntries = Array.from(byNetwork.entries()).sort((a, b) => b[1].count - a[1].count);
    for (const [netName, agg] of netEntries) {
      const r = summary.addRow([
        netName,
        agg.count,
        `${agg.gb.toFixed(2)} GB`,
        `GHS ${agg.amount.toFixed(2)}`,
      ]);
      r.eachCell((cell) => {
        cell.border = { bottom: { style: "thin", color: { argb: "FFE2E8F0" } } };
      });
    }

    summary.addRow([]);

    // Order Status Header (#059669)
    const stHeader = summary.addRow([
      "Order Status",
      "Orders Count",
      "Total GB",
      "Total Amount (GHS)",
    ]);
    stHeader.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF059669" } };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });
    stHeader.height = 22;

    const stEntries = Array.from(byStatus.entries()).sort((a, b) => b[1].count - a[1].count);
    for (const [stName, agg] of stEntries) {
      const r = summary.addRow([
        stName,
        agg.count,
        `${agg.gb.toFixed(2)} GB`,
        `GHS ${agg.amount.toFixed(2)}`,
      ]);
      r.eachCell((cell) => {
        cell.border = { bottom: { style: "thin", color: { argb: "FFE2E8F0" } } };
      });
    }

    // ── SHEET 2: Sent Orders ───────────────────────────────────────────────────
    const sheet = wb.addWorksheet("Sent Orders", {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    sheet.columns = [
      { header: "Order ID", key: "orderId", width: 14 },
      { header: "Date & Time", key: "createdAt", width: 21 },
      { header: "Phone Number", key: "phoneNumber", width: 16 },
      { header: "Network", key: "network", width: 20 },
      { header: "Data Size (GB)", key: "gb", width: 15 },
      { header: "Amount (GHS)", key: "amount", width: 14 },
      { header: "Status", key: "status", width: 18 },
      { header: "Batch Code", key: "batchCode", width: 20 },
      { header: "Source", key: "source", width: 14 },
      { header: "Delivered At", key: "deliveredAt", width: 21 },
      { header: "Failure / Refund Note", key: "note", width: 38 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });

    orders.forEach((o, idx) => {
      const safeNote =
        o.status === "CANCELLED" || o.status === "REFUNDED" || o.status === "FAILED"
          ? sanitizeCustomerRefundNote(o.failureReason, o.amount) || "—"
          : "—";

      const row = sheet.addRow({
        orderId: orderCode(o.id),
        createdAt: formatSqlDate(o.createdAt),
        phoneNumber: String(o.phoneNumber || ""),
        network: o.network,
        gb: `${Number(o.gbAmount || 0)} GB`,
        amount: Number(o.amount || 0).toFixed(2),
        status: o.status,
        batchCode: o.batch?.batchCode || "—",
        source: o.source || "WEB",
        deliveredAt: o.completedAt ? formatSqlDate(o.completedAt) : "—",
        note: safeNote,
      });

      // Keep leading zeros on phone numbers
      row.getCell(3).numFmt = "@";

      // Zebra striping matching sample (#F8FAFC on odd data rows = Excel row 3, 5, 7...)
      if (idx % 2 === 1) {
        row.eachCell((cell) => {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
        });
      }
      row.eachCell((cell) => {
        cell.border = { bottom: { style: "thin", color: { argb: "FFE2E8F0" } } };
        cell.alignment = { vertical: "middle" };
      });
    });

    const buffer = await wb.xlsx.writeBuffer();
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `Toppify-Orders-${stamp}.xlsx`;

    return new NextResponse(buffer as BodyInit, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
