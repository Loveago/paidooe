import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isPaystackConfigured, resolveMobileMoneyAccount } from "@/lib/paystack";
import { getSetting } from "@/lib/orders";
import { getClientIp } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeGhanaPhoneNumber, getNetworkFromGhanaPhone } from "@/lib/phone-utils";
import { handleRouteError, apiError } from "@/lib/api-helpers";

const resolveSchema = z.object({
  phoneNumber: z.string().min(9, "Enter a valid Ghana phone number").max(20),
  network: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const ip = await getClientIp();
    const rl = rateLimit(`resolve-momo:${ip}`, 30, 60_000);
    if (!rl.allowed) {
      return apiError(429, "Too many verification requests. Please wait a moment.");
    }

    const masterEnabled = await getSetting("paystack_enabled", "true");
    if (masterEnabled === "false") {
      return apiError(503, "Paystack is currently disabled.");
    }
    if (!(await isPaystackConfigured())) {
      return apiError(503, "Paystack name verification is not configured yet.");
    }

    const body = await request.json();
    const input = resolveSchema.parse(body);

    const normalized = normalizeGhanaPhoneNumber(input.phoneNumber);
    if (!/^0\d{9}$/.test(normalized)) {
      return apiError(400, "Enter a valid 10-digit Ghana phone number (e.g. 0551234567).");
    }

    // Prefer detected network for ported accuracy, falling back to selected network
    const detected = getNetworkFromGhanaPhone(normalized);
    const network =
      input.network?.trim() || detected || "MTN";

    try {
      const resolved = await resolveMobileMoneyAccount(normalized, network);
      return NextResponse.json({
        success: true,
        phoneNumber: normalized,
        network,
        accountName: resolved.account_name,
      });
    } catch (err: any) {
      // If selected network fails and prefix implies a different carrier, retry once with detected network
      if (detected && detected !== network.toUpperCase()) {
        try {
          const fallbackResolved = await resolveMobileMoneyAccount(normalized, detected);
          return NextResponse.json({
            success: true,
            phoneNumber: normalized,
            network: detected,
            accountName: fallbackResolved.account_name,
          });
        } catch {
          // fall through to error
        }
      }
      return apiError(
        422,
        err?.message || "Could not verify account name for this number."
      );
    }
  } catch (err) {
    return handleRouteError(err);
  }
}
