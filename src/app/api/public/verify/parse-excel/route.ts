import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { apiError, handleRouteError } from "@/lib/api-helpers";
import {
  isValidGhanaPhoneNumber,
  normalizeGhanaPhoneNumber,
} from "@/lib/mtn-verification";

export const dynamic = "force-dynamic";

function cellToString(val: unknown): string {
  if (val == null) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number") return Number.isFinite(val) ? String(Math.trunc(val)) : "";
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if (obj.text != null) return String(obj.text).trim();
    if (obj.result != null) return cellToString(obj.result);
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((r: any) => String(r?.text ?? "")).join("").trim();
    }
  }
  return String(val).trim();
}

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return apiError(400, "No file uploaded.");
    }

    const name = (file.name || "").toLowerCase();
    if (!name.endsWith(".xlsx") && !name.endsWith(".xls")) {
      return apiError(400, "Please upload an Excel file (.xlsx or .xls).");
    }

    const maxBytes = 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      return apiError(400, "File is too large (max 10 MB).");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as any);

    const unique = new Set<string>();
    for (const sheet of workbook.worksheets) {
      sheet.eachRow({ includeEmpty: false }, (row) => {
        row.eachCell({ includeEmpty: false }, (cell) => {
          const raw = cellToString(cell.value);
          if (!raw) return;

          // Match explicit Ghanaian phone numbers inside the cell
          const matches = raw.match(/(?:\+?233|0)\d{9}/g);
          if (matches) {
            for (const m of matches) {
              const norm = normalizeGhanaPhoneNumber(m);
              if (isValidGhanaPhoneNumber(norm)) unique.add(norm);
            }
            return;
          }

          // Handle Excel stripping leading 0 from 10-digit Ghana numbers (e.g. 553896248 -> 0553896248)
          const digits = raw.replace(/\D/g, "");
          if (/^[25]\d{8}$/.test(digits)) {
            const norm = normalizeGhanaPhoneNumber(`0${digits}`);
            if (isValidGhanaPhoneNumber(norm)) unique.add(norm);
          }
        });
      });
    }

    const numbers = Array.from(unique);
    if (numbers.length === 0) {
      return apiError(400, "No valid Ghanaian phone numbers found in that Excel file.");
    }

    return NextResponse.json({
      fileName: file.name,
      totalFound: numbers.length,
      numbers: numbers.slice(0, 500),
      truncated: numbers.length > 500,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
