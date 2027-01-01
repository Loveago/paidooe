import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { handleRouteError } from "@/lib/api-helpers";
import { checkAndRecordExcessWithdrawalAlerts } from "@/lib/withdrawal-excess-alerts";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const sourceParam = url.searchParams.get("source");

    if (sourceParam === "any") {
      const [dbUser, wallet] = await Promise.all([
        prisma.user.findUnique({
          where: { id: user.id },
          select: { affiliateBalance: true },
        }),
        prisma.storefrontWallet.findUnique({
          where: { userId: user.id },
          select: { balance: true },
        }),
      ]);
      const sfBalanceGHS = Number(wallet?.balance ?? 0) / 100;
      const affBalanceGHS = Number(dbUser?.affiliateBalance ?? 0);

      const [sfAlert, affAlert] = await Promise.all([
        checkAndRecordExcessWithdrawalAlerts(user.id, sfBalanceGHS, "Storefront"),
        checkAndRecordExcessWithdrawalAlerts(user.id, affBalanceGHS, "Affiliate"),
      ]);

      const alert =
        sfAlert?.severity === "severe"
          ? sfAlert
          : affAlert?.severity === "severe"
            ? affAlert
            : sfAlert || affAlert || null;

      return NextResponse.json({ alert });
    }

    const source = sourceParam === "affiliate" ? "Affiliate" : "Storefront";

    let balanceGHS = 0;
    if (source === "Affiliate") {
      const dbUser = await prisma.user.findUnique({
        where: { id: user.id },
        select: { affiliateBalance: true },
      });
      balanceGHS = Number(dbUser?.affiliateBalance ?? 0);
    } else {
      const wallet = await prisma.storefrontWallet.findUnique({
        where: { userId: user.id },
        select: { balance: true },
      });
      balanceGHS = Number(wallet?.balance ?? 0) / 100;
    }

    const alert = await checkAndRecordExcessWithdrawalAlerts(user.id, balanceGHS, source);
    return NextResponse.json({ alert });
  } catch (err) {
    return handleRouteError(err);
  }
}
