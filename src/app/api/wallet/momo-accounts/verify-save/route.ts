import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import {
  getSavedMomoAccounts,
  makeMomoAccountId,
  normalizeMomoPhone,
  saveMomoAccounts,
  verifyMomoOtp,
  type SavedMomoAccount,
} from "@/lib/saved-momo";

const schema = z.object({
  phoneNumber: z.string().min(9).max(20),
  network: z.enum(["MTN", "TELECEL", "AIRTELTIGO"]),
  accountName: z.string().min(2).max(120),
  code: z.string().min(6).max(6),
  setAsDefault: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const input = schema.parse(await request.json());

    const phone = normalizeMomoPhone(input.phoneNumber);
    if (!/^0\d{9}$/.test(phone)) {
      return apiError(400, "Enter a valid 10-digit Ghanaian phone number.");
    }

    const check = await verifyMomoOtp(user.id, phone, input.code);
    if (!check.valid) {
      return apiError(400, check.error || "Invalid OTP code.");
    }

    const existing = await getSavedMomoAccounts(user.id);
    const shouldBeDefault = input.setAsDefault || existing.length === 0;
    const matchIndex = existing.findIndex(
      (a) => a.phoneNumber === phone && a.network === input.network
    );

    let updated: SavedMomoAccount[];
    let savedAccount: SavedMomoAccount;

    if (matchIndex >= 0) {
      savedAccount = {
        ...existing[matchIndex],
        accountName: input.accountName.trim(),
        verifiedAt: new Date().toISOString(),
        isDefault: shouldBeDefault ? true : existing[matchIndex].isDefault,
      };
      updated = existing.map((a, idx) => {
        if (idx === matchIndex) return savedAccount;
        return shouldBeDefault ? { ...a, isDefault: false } : a;
      });
    } else {
      savedAccount = {
        id: makeMomoAccountId(),
        phoneNumber: phone,
        network: input.network,
        accountName: input.accountName.trim(),
        isDefault: shouldBeDefault,
        verifiedAt: new Date().toISOString(),
      };
      updated = [
        ...existing.map((a) => (shouldBeDefault ? { ...a, isDefault: false } : a)),
        savedAccount,
      ];
    }

    await saveMomoAccounts(user.id, updated);
    return NextResponse.json({
      success: true,
      account: savedAccount,
      accounts: updated,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
