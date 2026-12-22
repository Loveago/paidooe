import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { TopUpGhClient, normalizeTopUpGhNetwork } from "@/lib/provider-apis/topupgh";
import { TskconnectClient, resolveTskconnectPackageId, generateTskconnectReference } from "@/lib/provider-apis/tskconnect";
import { GhconnectClient } from "@/lib/provider-apis/ghconnect";
import { BigwindataClient } from "@/lib/provider-apis/bigwindata";
import { BigwinTelecelClient } from "@/lib/provider-apis/bigwin-telecel";
import { getProviderRoutingConfig } from "@/lib/provider-apis/router";
import { handleRouteError, apiError } from "@/lib/api-helpers";

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();
    const body = await request.json();
    const { action, provider = "TOPUPGH", recipient = "0241234567", gbAmount = 1, network = "MTN" } = body;

    const config = await getProviderRoutingConfig();

    // ── TopUpGH Test Actions ──
    if (action === "test_topupgh_connection") {
      const client = new TopUpGhClient({
        ...config.topupgh,
        apiKey: body.apiKey || config.topupgh.apiKey,
        apiSecret: body.apiSecret || config.topupgh.apiSecret,
        baseUrl: body.baseUrl || config.topupgh.baseUrl,
      });
      const res = await client.testConnection();
      return NextResponse.json({ success: true, result: res });
    }

    if (action === "test_topupgh_balance") {
      const client = new TopUpGhClient({
        ...config.topupgh,
        apiKey: body.apiKey || config.topupgh.apiKey,
        apiSecret: body.apiSecret || config.topupgh.apiSecret,
        baseUrl: body.baseUrl || config.topupgh.baseUrl,
      });
      const balanceRes = await client.getWalletBalance();
      return NextResponse.json({ success: true, balance: balanceRes, raw: balanceRes });
    }

    if (action === "test_topupgh_products") {
      const client = new TopUpGhClient({
        ...config.topupgh,
        apiKey: body.apiKey || config.topupgh.apiKey,
        apiSecret: body.apiSecret || config.topupgh.apiSecret,
        baseUrl: body.baseUrl || config.topupgh.baseUrl,
      });
      const res = await client.getProducts(network);
      return NextResponse.json({ success: true, products: res.products, total: res.total });
    }

    if (action === "test_topupgh_verify") {
      const client = new TopUpGhClient({
        ...config.topupgh,
        apiKey: body.apiKey || config.topupgh.apiKey,
        apiSecret: body.apiSecret || config.topupgh.apiSecret,
        baseUrl: body.baseUrl || config.topupgh.baseUrl,
      });
      const res = await client.checkBeneficiariesBulk([recipient]);
      return NextResponse.json({ success: true, verification: res });
    }

    // ── Tskconnect Test Actions ──
    if (action === "test_tskconnect_balance") {
      const client = new TskconnectClient({
        ...config.tskconnect,
        apiKey: body.apiKey || config.tskconnect.apiKey,
        baseUrl: body.baseUrl || config.tskconnect.baseUrl,
      });
      const balanceRes = await client.getBalance();
      return NextResponse.json({ success: true, balance: balanceRes.data, raw: balanceRes });
    }

    if (action === "test_tskconnect_verify") {
      const client = new TskconnectClient({
        ...config.tskconnect,
        apiKey: body.apiKey || config.tskconnect.apiKey,
        baseUrl: body.baseUrl || config.tskconnect.baseUrl,
      });
      const res = await client.verifyNumbers([recipient]);
      return NextResponse.json({ success: true, verification: res });
    }

    if (action === "test_tskconnect_packages") {
      const client = new TskconnectClient({
        ...config.tskconnect,
        apiKey: body.apiKey || config.tskconnect.apiKey,
        baseUrl: body.baseUrl || config.tskconnect.baseUrl,
      });
      const res = await client.getPackages(network);
      return NextResponse.json({ success: true, packages: res.data });
    }

    // ── GHConnect Test Actions ──
    if (action === "test_ghconnect_balance") {
      const client = new GhconnectClient({
        ...config.ghconnect,
        apiKey: body.apiKey || config.ghconnect.apiKey,
        baseUrl: body.baseUrl || config.ghconnect.baseUrl,
      });
      const balance = await client.getBalance();
      return NextResponse.json({ success: true, balance });
    }

    // ── BigWin Data Test Actions ──
    if (action === "test_bigwindata_balance") {
      const client = new BigwindataClient({
        ...config.bigwindata,
        apiKey: body.apiKey || config.bigwindata.apiKey,
        baseUrl: body.baseUrl || config.bigwindata.baseUrl,
      });
      const balance = await client.getBalance();
      return NextResponse.json({ success: true, balance });
    }

    // ── BigWin Portal (Telecel) Test Actions ──
    if (action === "test_bigwin_telecel_packages") {
      const client = new BigwinTelecelClient({
        ...config.bigwinTelecel,
        apiKey: body.apiKey || config.bigwinTelecel.apiKey,
        baseUrl: body.baseUrl || config.bigwinTelecel.baseUrl,
      });
      const packages = await client.getPackages();
      return NextResponse.json({ success: true, count: packages.length, packages });
    }

    if (action === "test_order") {
      if (provider === "TOPUPGH") {
        const client = new TopUpGhClient({
          ...config.topupgh,
          apiKey: body.apiKey || config.topupgh.apiKey,
          apiSecret: body.apiSecret || config.topupgh.apiSecret,
          baseUrl: body.baseUrl || config.topupgh.baseUrl,
        });
        const order = await client.createOrders([
          {
            _beneficiary_number: recipient,
            network: normalizeTopUpGhNetwork(network),
            _data_size: Number(gbAmount),
          },
        ]);
        return NextResponse.json({ success: true, provider: "TOPUPGH", order });
      }

      if (provider === "TSKCONNECT") {
        const client = new TskconnectClient({
          ...config.tskconnect,
          apiKey: body.apiKey || config.tskconnect.apiKey,
          baseUrl: body.baseUrl || config.tskconnect.baseUrl,
        });
        const packageId = resolveTskconnectPackageId(network, gbAmount);
        const reference = generateTskconnectReference(`TEST-${Date.now()}`);
        const order = await client.submitOrder({
          network,
          packageId,
          recipient,
          reference,
          idempotencyKey: reference,
        });
        return NextResponse.json({ success: true, provider: "TSKCONNECT", order });
      }

      return apiError(400, "Unsupported provider for test order");
    }

    return apiError(400, `Unknown action: ${action}`);
  } catch (err: any) {
    return handleRouteError(err);
  }
}
