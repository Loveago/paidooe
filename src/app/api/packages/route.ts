import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleRouteError, apiError } from "@/lib/api-helpers";
import { getOrderAvailabilityStatus, getSetting, resolveUserWholesalePrice } from "@/lib/orders";
import { getNetworkAvailabilityMap, normalizeNetworkKey } from "@/lib/network-availability";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const [allPackages, networkMap] = await Promise.all([
      prisma.dataPackage.findMany({
        where: { active: true },
        orderBy: [{ network: "asc" }, { gbAmount: "asc" }, { sortOrder: "asc" }],
      }),
      getNetworkAvailabilityMap(),
    ]);
    const packages = allPackages.filter((p) => networkMap[normalizeNetworkKey(p.network)] !== false);

    const showPricesSetting = await getSetting("show_package_prices_to_users", "true");
    const showPrices = showPricesSetting !== "false";

    const data = await Promise.all(
      packages.map(async (p) => {
        const distinctPrice = await resolveUserWholesalePrice(user, p);
        return {
          id: p.id,
          network: p.network,
          name: p.name,
          gbAmount: p.gbAmount,
          description: p.description,
          retailPriceGHS: showPrices ? p.retailPriceGHS : null,
          price: showPrices ? distinctPrice : null,
        };
      })
    );

    const [killSwitch, availability] = await Promise.all([
      prisma.systemSetting.findUnique({
        where: { key: "number_submission_page_enabled" },
      }),
      getOrderAvailabilityStatus(),
    ]);
    const submissionEnabled = killSwitch?.value !== "false";

    return NextResponse.json(
      {
        packages: data,
        submissionEnabled,
        pricesHidden: !showPrices,
        availability,
        userBalance: user.balance,
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
