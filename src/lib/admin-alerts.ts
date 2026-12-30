import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";

const recentAlertTimestamps = new Map<string, number>();
const DEDUPE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export async function notifyAdminsDuplicatePaystack(input: {
  kind: "WALLET_TOPUP" | "ORDER" | "STOREFRONT_ORDER";
  reference: string;
  amountGHS?: number | null;
  userId?: string | null;
  target: string;
  link?: string;
  detail?: string;
}): Promise<void> {
  try {
    const key = `${input.kind}:${input.reference}`;
    const lastSent = recentAlertTimestamps.get(key) ?? 0;
    if (Date.now() - lastSent < DEDUPE_WINDOW_MS) return;
    recentAlertTimestamps.set(key, Date.now());

    // Keep map bounded
    if (recentAlertTimestamps.size > 500) {
      const oldestKey = recentAlertTimestamps.keys().next().value;
      if (oldestKey) recentAlertTimestamps.delete(oldestKey);
    }

    const label =
      input.kind === "WALLET_TOPUP"
        ? "Wallet Top-Up"
        : input.kind === "STOREFRONT_ORDER"
          ? "Storefront Order"
          : "Order";

    const amountStr =
      typeof input.amountGHS === "number" && Number.isFinite(input.amountGHS)
        ? ` (GHS ${input.amountGHS.toFixed(2)})`
        : "";

    const title = `Duplicate Paystack ${label} Blocked`;
    const message = `Paystack sent a duplicate payment confirmation for ref "${input.reference}"${amountStr}. Double-credit / double-order was automatically blocked.${input.detail ? ` ${input.detail}` : ""}`;

    const admins = await prisma.user.findMany({
      where: { role: "ADMIN" },
      select: { id: true },
    });

    if (admins.length > 0) {
      await prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          type: "DANGER",
          title,
          message,
          link: input.link || "/admin/audit-logs",
          read: false,
        })),
      });
    }

    await recordAudit({
      userId: input.userId || undefined,
      actorLabel: "paystack-webhook",
      action: "security.paystack_duplicate_blocked",
      target: input.target,
      newValue: JSON.stringify({
        kind: input.kind,
        reference: input.reference,
        amountGHS: input.amountGHS ?? null,
        detail: input.detail ?? null,
      }),
    });
  } catch (err) {
    console.error("Failed to notify admins about duplicate Paystack event:", err);
  }
}
