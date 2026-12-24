import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { getSavedMomoAccounts, saveMomoAccounts } from "@/lib/saved-momo";
import { isArkeselSmsVerificationActive } from "@/lib/arkesel";

const idSchema = z.object({ id: z.string().min(1) });

/** List the signed-in user's saved & OTP-verified MoMo payout accounts. */
export async function GET() {
  try {
    const user = await requireUser();
    const [accounts, smsEnabled] = await Promise.all([
      getSavedMomoAccounts(user.id),
      isArkeselSmsVerificationActive(),
    ]);
    return NextResponse.json({ accounts, smsEnabled });
  } catch (err) {
    return handleRouteError(err);
  }
}

/** Set an existing saved MoMo account as the default. */
export async function PATCH(request: NextRequest) {
  try {
    const user = await requireUser();
    const { id } = idSchema.parse(await request.json());

    const accounts = await getSavedMomoAccounts(user.id);
    if (!accounts.some((a) => a.id === id)) {
      return apiError(404, "Saved MoMo account not found.");
    }

    const updated = accounts.map((a) => ({
      ...a,
      isDefault: a.id === id,
    }));
    await saveMomoAccounts(user.id, updated);
    return NextResponse.json({ accounts: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}

/** Delete a saved MoMo account (promotes the next remaining one if deleting default). */
export async function DELETE(request: NextRequest) {
  try {
    const user = await requireUser();
    const { id } = idSchema.parse(await request.json());

    const accounts = await getSavedMomoAccounts(user.id);
    const target = accounts.find((a) => a.id === id);
    if (!target) {
      return apiError(404, "Saved MoMo account not found.");
    }

    let remaining = accounts.filter((a) => a.id !== id);
    if (target.isDefault && remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
      remaining = remaining.map((a, idx) => ({ ...a, isDefault: idx === 0 }));
    }

    await saveMomoAccounts(user.id, remaining);
    return NextResponse.json({ accounts: remaining });
  } catch (err) {
    return handleRouteError(err);
  }
}
