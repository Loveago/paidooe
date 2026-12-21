import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import { normalizeGhanaPhoneNumber, isValidGhanaPhoneNumber } from "@/lib/phone-utils";

const MAX_EXCEL_BYTES = 100 * 1024 * 1024; // 100MB

function cellToString(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    // Avoid scientific notation for phone numbers stored as numbers in Excel
    return Math.round(value).toString();
  }
  if (typeof value === "boolean") return "";
  if (typeof value === "object") {
    const v = value as Record<string, unknown>;
    if (typeof v.text === "string") return v.text.trim();
    if (Array.isArray(v.richText)) {
      return v.richText
        .map((r) => (typeof (r as { text?: unknown }).text === "string" ? (r as { text: string }).text : ""))
        .join("")
        .trim();
    }
    if (typeof v.result === "string") return v.result.trim();
    if (typeof v.result === "number" && Number.isFinite(v.result)) {
      return Math.round(v.result).toString();
    }
    if (v.error != null) return "";
  }
  return String(value).trim();
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;

    const job = await prisma.topUpGhBulkCheckJob.findUnique({ where: { id } });
    if (!job) {
      return NextResponse.json({ error: "Bulk check job not found" }, { status: 404 });
    }

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Upload an Excel (.xlsx) file." }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: "The uploaded file is empty." }, { status: 400 });
    }
    if (file.size > MAX_EXCEL_BYTES) {
      return NextResponse.json({ error: "File exceeds the 100MB upload limit." }, { status: 400 });
    }

    const lowerName = (file.name || "").toLowerCase();
    if (lowerName.endsWith(".xls") && !lowerName.endsWith(".xlsx")) {
      return NextResponse.json(
        { error: "Legacy .xls format is not supported. Please save the workbook as .xlsx or .csv and upload again." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);

    const seen = new Set<string>();

    workbook.eachSheet((worksheet) => {
      worksheet.eachRow({ includeEmpty: false }, (row) => {
        row.eachCell({ includeEmpty: false }, (cell) => {
          const text = cellToString(cell.value);
          if (!text || text.length < 9) return;
          // Handle cells that may contain multiple comma/space separated numbers
          const tokens = text.split(/[\s,;|]+/);
          for (const token of tokens) {
            const cleaned = token.replace(/[^\d+]/g, "").trim();
            if (!cleaned || cleaned.length < 9) continue;
            const norm = normalizeGhanaPhoneNumber(cleaned);
            if (isValidGhanaPhoneNumber(norm)) {
              seen.add(norm);
            }
          }
        });
      });
    });

    const normalized = Array.from(seen);
    if (normalized.length === 0) {
      return NextResponse.json(
        { error: "No valid Ghana phone numbers were found in the Excel workbook." },
        { status: 400 }
      );
    }

    // Insert in sub-batches of 5,000 so Postgres statements stay snappy even for 1M+ rows
    let inserted = 0;
    for (let i = 0; i < normalized.length; i += 5_000) {
      const slice = normalized.slice(i, i + 5_000);
      const res = await prisma.topUpGhBulkCheckItem.createMany({
        data: slice.map((num) => ({
          jobId: id,
          normalizedNumber: num,
          status: "PENDING",
        })),
        skipDuplicates: true,
      });
      inserted += res.count;
    }

    const totalNumbers = await prisma.topUpGhBulkCheckItem.count({
      where: { jobId: id },
    });

    await prisma.topUpGhBulkCheckJob.update({
      where: { id },
      data: { totalNumbers },
    });

    return NextResponse.json({
      received: normalized.length,
      inserted,
      duplicatesSkipped: normalized.length - inserted,
      totalNumbers,
    });
  } catch (err: any) {
    console.error("[bulk-check/upload-excel] Error:", err);
    return handleRouteError(err);
  }
}
