import assert from "assert";
import { prisma } from "../src/lib/prisma";
import {
  ensureUserAffiliateCode,
  distributeAffiliateCommissions,
  reverseAffiliateCommissions,
  requestAffiliateWithdrawal,
  approveAffiliateWithdrawal,
  rejectAffiliateWithdrawal,
  saveAgentAffiliatePricingSheet,
  getAgentAffiliateOverview,
  getAgentAffiliatePricingSheet,
} from "../src/lib/affiliate";
import { resolveUserWholesalePrice } from "../src/lib/orders";

async function runE2ETests() {
  console.log("==================================================================");
  console.log("🚀 Starting End-to-End Tests: Multi-Tier Affiliate & Wallet System");
  console.log("==================================================================\n");

  const timestamp = Date.now();
  const testUsers: string[] = [];
  const testOrders: number[] = [];
  const testPackages: string[] = [];

  try {
    // -------------------------------------------------------------------------
    // Step 0: Ensure a base Pricing Profile and a DataPackage exist
    // -------------------------------------------------------------------------
    console.log("Step 0: Setting up test DataPackage and Platform Base Wholesale Pricing...");
    let testProfile = await prisma.pricingProfile.findFirst({
      where: { isDefault: true },
    });
    if (!testProfile) {
      testProfile = await prisma.pricingProfile.create({
        data: {
          name: `Test Profile ${timestamp}`,
          type: "RETAIL",
          isDefault: true,
          active: true,
        },
      });
    }

    // Create a unique test package (e.g. MTN 99GB test package)
    const testPkg = await prisma.dataPackage.create({
      data: {
        network: "MTN",
        name: `E2E Test MTN Bundle ${timestamp}`,
        gbAmount: 99.0 + (timestamp % 100) / 1000, // Unique gbAmount
        retailPriceGHS: 10.0, // Base platform cost = 10 GHS
        active: true,
      },
    });
    testPackages.push(testPkg.id);

    // Set tier price in profile
    await prisma.priceTier.upsert({
      where: {
        profileId_gbAmount: {
          profileId: testProfile.id,
          gbAmount: testPkg.gbAmount,
        },
      },
      update: { priceGHS: 10.0 },
      create: {
        profileId: testProfile.id,
        gbAmount: testPkg.gbAmount,
        priceGHS: 10.0,
      },
    });
    console.log(`   ✓ Test package created (${testPkg.name}) with base wholesale cost = GHS 10.00\n`);

    // -------------------------------------------------------------------------
    // Step 1: Create 3-Tier Agent Network
    // Root Agent -> Sub-Agent A -> Sub-Agent B
    // -------------------------------------------------------------------------
    console.log("Step 1: Provisioning 3-tier affiliate hierarchy (Root -> A -> B)...");
    
    // 1. Root Agent
    const rootAgent = await prisma.user.create({
      data: {
        name: `Root Agent ${timestamp}`,
        email: `root_${timestamp}@testaffiliate.com`,
        passwordHash: "hash",
        role: "RESELLER",
        status: "ACTIVE",
        balance: 100.0,
        affiliateBalance: 0.0,
      },
    });
    testUsers.push(rootAgent.id);
    const rootCode = await ensureUserAffiliateCode(rootAgent.id, rootAgent.name);
    console.log(`   ✓ Root Agent created with code: ${rootCode}`);

    // 2. Sub-Agent A (registers under Root Agent)
    const subAgentA = await prisma.user.create({
      data: {
        name: `Sub-Agent A ${timestamp}`,
        email: `agent_a_${timestamp}@testaffiliate.com`,
        passwordHash: "hash",
        role: "RESELLER",
        status: "ACTIVE",
        balance: 50.0,
        affiliateBalance: 0.0,
        referredById: rootAgent.id,
      },
    });
    testUsers.push(subAgentA.id);
    const agentACode = await ensureUserAffiliateCode(subAgentA.id, subAgentA.name);
    console.log(`   ✓ Sub-Agent A registered under Root Agent (code: ${agentACode})`);

    // 3. Sub-Agent B (registers under Sub-Agent A)
    const subAgentB = await prisma.user.create({
      data: {
        name: `Sub-Agent B ${timestamp}`,
        email: `agent_b_${timestamp}@testaffiliate.com`,
        passwordHash: "hash",
        role: "RESELLER",
        status: "ACTIVE",
        balance: 50.0,
        affiliateBalance: 0.0,
        referredById: subAgentA.id,
      },
    });
    testUsers.push(subAgentB.id);

    // 4. Sub-Agent C (registers under Sub-Agent B -> Level 3 below Root)
    const subAgentC = await prisma.user.create({
      data: {
        name: `Sub-Agent C ${timestamp}`,
        email: `agent_c_${timestamp}@testaffiliate.com`,
        passwordHash: "hash",
        role: "USER",
        status: "ACTIVE",
        balance: 50.0,
        affiliateBalance: 0.0,
        referredById: subAgentB.id,
      },
    });
    testUsers.push(subAgentC.id);

    // 5. Sub-Agent D (registers under Sub-Agent C -> Level 4 below Root, tests 3-tier cap)
    const subAgentD = await prisma.user.create({
      data: {
        name: `Sub-Agent D ${timestamp}`,
        email: `agent_d_${timestamp}@testaffiliate.com`,
        passwordHash: "hash",
        role: "USER",
        status: "ACTIVE",
        balance: 50.0,
        affiliateBalance: 0.0,
        referredById: subAgentC.id,
      },
    });
    testUsers.push(subAgentD.id);
    console.log(`   ✓ 4-level chain created: Root -> A -> B -> C -> D\n`);

    // Verify hierarchy links
    assert.strictEqual(subAgentD.referredById, subAgentC.id, "D must be referred by C");
    assert.strictEqual(subAgentC.referredById, subAgentB.id, "C must be referred by B");
    assert.strictEqual(subAgentB.referredById, subAgentA.id, "B must be referred by A");
    assert.strictEqual(subAgentA.referredById, rootAgent.id, "A must be referred by Root");
    assert.strictEqual(rootAgent.referredById, null, "Root must not have an upline");

    // -------------------------------------------------------------------------
    // Step 2: Configure Wholesale Price Sheets
    // Root sets price for A = 12 GHS
    // A sets price for B = 13 GHS
    // B sets price for C = 15 GHS
    // C sets price for D = 16 GHS
    // -------------------------------------------------------------------------
    console.log("Step 2: Configuring customized wholesale price sheets...");

    await saveAgentAffiliatePricingSheet(rootAgent.id, [
      { packageId: testPkg.id, priceGHS: 12.0 },
    ]);
    await saveAgentAffiliatePricingSheet(subAgentA.id, [
      { packageId: testPkg.id, priceGHS: 13.0 },
    ]);
    await saveAgentAffiliatePricingSheet(subAgentB.id, [
      { packageId: testPkg.id, priceGHS: 15.0 },
    ]);
    await saveAgentAffiliatePricingSheet(subAgentC.id, [
      { packageId: testPkg.id, priceGHS: 16.0 },
    ]);

    const rootCost = await resolveUserWholesalePrice(rootAgent.id, testPkg);
    assert.strictEqual(rootCost, 10.0, `Root agent cost must be 10.00, got ${rootCost}`);
    const agentACost = await resolveUserWholesalePrice(subAgentA.id, testPkg);
    assert.strictEqual(agentACost, 12.0, `Sub-Agent A cost must be 12.00, got ${agentACost}`);
    const agentBCost = await resolveUserWholesalePrice(subAgentB.id, testPkg);
    assert.strictEqual(agentBCost, 13.0, `Sub-Agent B cost must be 13.00, got ${agentBCost}`);
    const agentCCost = await resolveUserWholesalePrice(subAgentC.id, testPkg);
    assert.strictEqual(agentCCost, 15.0, `Sub-Agent C cost must be 15.00, got ${agentCCost}`);
    const agentDCost = await resolveUserWholesalePrice(subAgentD.id, testPkg);
    assert.strictEqual(agentDCost, 16.0, `Sub-Agent D cost must be 16.00, got ${agentDCost}`);

    console.log(`   ✓ Root Cost: ${rootCost.toFixed(2)}, A: ${agentACost.toFixed(2)}, B: ${agentBCost.toFixed(2)}, C: ${agentCCost.toFixed(2)}, D: ${agentDCost.toFixed(2)}\n`);

    // -------------------------------------------------------------------------
    // Step 3: 3-Level Cascading Commission Test
    // Sub-Agent C buys at 15 GHS:
    // - Tier 1 (B): 15 - 13 = 2.00 GHS
    // - Tier 2 (A): 13 - 12 = 1.00 GHS
    // - Tier 3 (Root): 12 - 10 = 2.00 GHS
    // -------------------------------------------------------------------------
    console.log("Step 3: Simulating order by Sub-Agent C and checking 3-level cascading commissions...");

    const order1 = await prisma.order.create({
      data: {
        userId: subAgentC.id,
        phoneNumber: "0241112233",
        network: "MTN",
        gbAmount: testPkg.gbAmount,
        packageId: testPkg.id,
        amount: 15.0,
        status: "PENDING",
        source: "WEB",
      },
    });
    testOrders.push(order1.id);

    const commissions = await prisma.$transaction(async (tx) => {
      return await distributeAffiliateCommissions(tx, {
        originOrderId: order1.id,
        userId: subAgentC.id,
        packageId: testPkg.id,
        gbAmount: testPkg.gbAmount,
        network: "MTN",
        amount: 15.0,
      });
    }, { maxWait: 15000, timeout: 30000 });

    assert.strictEqual(commissions.length, 3, "Must distribute across all 3 tiers");

    const tier1 = commissions.find((c) => c.tierLevel === 1);
    assert.ok(tier1 && tier1.beneficiaryId === subAgentB.id && tier1.amount === 2.0, "Tier 1 (B) must earn 2.00 GHS");

    const tier2 = commissions.find((c) => c.tierLevel === 2);
    assert.ok(tier2 && tier2.beneficiaryId === subAgentA.id && tier2.amount === 1.0, "Tier 2 (A) must earn 1.00 GHS");

    const tier3 = commissions.find((c) => c.tierLevel === 3);
    assert.ok(tier3 && tier3.beneficiaryId === rootAgent.id && tier3.amount === 2.0, "Tier 3 (Root) must earn 2.00 GHS");

    const freshAgentB = await prisma.user.findUnique({ where: { id: subAgentB.id } });
    const freshAgentA = await prisma.user.findUnique({ where: { id: subAgentA.id } });
    const freshRoot = await prisma.user.findUnique({ where: { id: rootAgent.id } });

    assert.strictEqual(freshAgentB?.affiliateBalance, 2.0);
    assert.strictEqual(freshAgentA?.affiliateBalance, 1.0);
    assert.strictEqual(freshRoot?.affiliateBalance, 2.0);
    assert.strictEqual(freshAgentB?.balance, 50.0);
    assert.strictEqual(freshAgentA?.balance, 50.0);
    assert.strictEqual(freshRoot?.balance, 100.0);

    console.log("   ✓ Tier 1 (B) +2.00, Tier 2 (A) +1.00, Tier 3 (Root) +2.00 credited to affiliateBalance\n");

    // -------------------------------------------------------------------------
    // Step 3B: 4th-Level Cap Test (Sub-Agent D buys at 16 GHS -> Root must NOT earn)
    // -------------------------------------------------------------------------
    console.log("Step 3B: Verifying 3-level depth cap on 4th-level sale (by Sub-Agent D)...");
    const order2 = await prisma.order.create({
      data: {
        userId: subAgentD.id,
        phoneNumber: "0241112244",
        network: "MTN",
        gbAmount: testPkg.gbAmount,
        packageId: testPkg.id,
        amount: 16.0,
        status: "PENDING",
        source: "WEB",
      },
    });
    testOrders.push(order2.id);

    const commissionsD = await prisma.$transaction(async (tx) => {
      return await distributeAffiliateCommissions(tx, {
        originOrderId: order2.id,
        userId: subAgentD.id,
        packageId: testPkg.id,
        gbAmount: testPkg.gbAmount,
        network: "MTN",
        amount: 16.0,
      });
    }, { maxWait: 15000, timeout: 30000 });

    assert.strictEqual(commissionsD.length, 3, "Must cap at 3 tiers (C, B, A)");
    assert.strictEqual(commissionsD.find((c) => c.beneficiaryId === rootAgent.id), undefined, "Root (4th level) must NOT earn");

    // Reverse order2 so balances are clean before Step 4
    await prisma.$transaction(async (tx) => {
      return await reverseAffiliateCommissions(tx, order2.id);
    }, { maxWait: 15000, timeout: 30000 });
    console.log("   ✓ 4th-level cap verified (Root earned 0 on 4th-level sale)\n");

    // -------------------------------------------------------------------------
    // Step 4: Reversal on Order Cancellation / Refund Test (all 3 tiers)
    // -------------------------------------------------------------------------
    console.log("Step 4: Testing 3-tier affiliate commission reversal on order refund...");

    const reversedAmount = await prisma.$transaction(async (tx) => {
      return await reverseAffiliateCommissions(tx, order1.id);
    }, { maxWait: 15000, timeout: 30000 });
    assert.strictEqual(reversedAmount, 5.0, "Total reversed commission must equal 5.00 GHS (2.00 + 1.00 + 2.00)");

    const afterRefundAgentB = await prisma.user.findUnique({ where: { id: subAgentB.id } });
    const afterRefundAgentA = await prisma.user.findUnique({ where: { id: subAgentA.id } });
    const afterRefundRoot = await prisma.user.findUnique({ where: { id: rootAgent.id } });

    assert.strictEqual(afterRefundAgentB?.affiliateBalance, 0.0);
    assert.strictEqual(afterRefundAgentA?.affiliateBalance, 0.0);
    assert.strictEqual(afterRefundRoot?.affiliateBalance, 0.0);
    console.log("   ✓ All 3 tiers accurately reversed and debited from affiliate balance\n");

    // -------------------------------------------------------------------------
    // Step 5: Affiliate Wallet Withdrawals & Transfers
    // -------------------------------------------------------------------------
    console.log("Step 5: Testing Affiliate Wallet Withdrawals & Transfers...");

    // Fund Root Agent affiliate balance with 25 GHS
    await prisma.user.update({
      where: { id: rootAgent.id },
      data: { affiliateBalance: 25.0 },
    });

    // Test 5A: Instant Transfer to Main Operating Wallet
    console.log("   5A: Instant Transfer to Main Wallet...");
    const transferResult = await requestAffiliateWithdrawal(rootAgent.id, {
      amount: 10.0,
      payoutMethod: "MAIN_WALLET",
    });

    assert.strictEqual(transferResult.status, "APPROVED");
    assert.strictEqual(transferResult.payoutMethod, "MAIN_WALLET");
    assert.strictEqual(transferResult.amount, 10.0);

    const postTransferRoot = await prisma.user.findUnique({ where: { id: rootAgent.id } });
    assert.strictEqual(postTransferRoot?.affiliateBalance, 15.0, "Affiliate balance must decrease to 15.00");
    assert.strictEqual(postTransferRoot?.balance, 110.0, "Main operating balance must increase from 100.00 to 110.00");
    console.log("   ✓ Instant transfer succeeded: GHS 10.00 moved from affiliate to main wallet");

    // Test 5B: Mobile Money (MoMo) Payout Request
    console.log("   5B: Requesting Mobile Money Payout (MTN MoMo)...");
    const momoResult = await requestAffiliateWithdrawal(rootAgent.id, {
      amount: 10.0,
      payoutMethod: "MOMO",
      network: "MTN",
      momoNumber: "0242319697",
      accountName: "Felix Dzrah",
    });

    assert.strictEqual(momoResult.status, "PENDING");
    assert.strictEqual(momoResult.payoutMethod, "MOMO");
    assert.strictEqual(momoResult.momoNumber, "0242319697");

    const postMomoRoot = await prisma.user.findUnique({ where: { id: rootAgent.id } });
    assert.strictEqual(postMomoRoot?.affiliateBalance, 5.0, "Affiliate balance must decrease to 5.00 while held in escrow");

    // Test 5C: Admin Approves MoMo Withdrawal
    console.log("   5C: Admin Approves MoMo Payout...");
    const approvedWd = await approveAffiliateWithdrawal(momoResult.id, "superadmin@bdport.com");
    assert.strictEqual(approvedWd.status, "APPROVED");
    console.log("   ✓ MoMo payout approved by admin");

    // Test 5D: Admin Rejects MoMo Withdrawal with Automated Balance Refund
    console.log("   5D: Testing MoMo rejection and automated refund to affiliate wallet...");
    // Request another 5 GHS MoMo withdrawal
    const momoResult2 = await requestAffiliateWithdrawal(rootAgent.id, {
      amount: 5.0,
      payoutMethod: "MOMO",
      network: "TELECEL",
      momoNumber: "0201112233",
      accountName: "Felix Telecel",
    });

    const preRejectRoot = await prisma.user.findUnique({ where: { id: rootAgent.id } });
    assert.strictEqual(preRejectRoot?.affiliateBalance, 0.0);

    // Admin rejects with reason
    const rejectedWd = await rejectAffiliateWithdrawal(momoResult2.id, "Invalid momo number provided", "superadmin@bdport.com");
    assert.strictEqual(rejectedWd.status, "REJECTED");
    assert.strictEqual(rejectedWd.adminNote, "Invalid momo number provided");

    const postRejectRoot = await prisma.user.findUnique({ where: { id: rootAgent.id } });
    assert.strictEqual(postRejectRoot?.affiliateBalance, 5.0, "Rejected amount must be fully refunded back to affiliate balance");
    console.log("   ✓ Rejection test passed: GHS 5.00 immediately refunded back to affiliate wallet\n");

    // Test 5E: Storefront Wallet Transfer (blocked without storefront, succeeds with storefront)
    console.log("   5E: Testing Transfer to Storefront Wallet...");
    let noStorefrontFailed = false;
    try {
      await requestAffiliateWithdrawal(rootAgent.id, {
        amount: 5.0,
        payoutMethod: "STOREFRONT_WALLET",
      });
    } catch {
      noStorefrontFailed = true;
    }
    assert.ok(noStorefrontFailed, "Transfer to Storefront Wallet must fail if user has no storefront");

    await prisma.storefront.create({
      data: {
        userId: rootAgent.id,
        slug: `test-sf-${timestamp}`,
        name: `Test Storefront ${timestamp}`,
      },
    });
    await prisma.storefrontWallet.create({
      data: {
        userId: rootAgent.id,
        balance: 0,
        pendingBalance: 0,
      },
    });

    const sfTransferResult = await requestAffiliateWithdrawal(rootAgent.id, {
      amount: 5.0,
      payoutMethod: "STOREFRONT_WALLET",
    });
    assert.strictEqual(sfTransferResult.status, "APPROVED");
    assert.strictEqual(sfTransferResult.payoutMethod, "STOREFRONT_WALLET");

    const postSfRoot = await prisma.user.findUnique({ where: { id: rootAgent.id } });
    const postSfWallet = await prisma.storefrontWallet.findUnique({ where: { userId: rootAgent.id } });
    assert.strictEqual(postSfRoot?.affiliateBalance, 0.0, "Affiliate balance must drop to 0.00 after storefront transfer");
    assert.strictEqual(postSfWallet?.balance, 500, "Storefront wallet balance must be 500 pesewas (GHS 5.00)");
    console.log("   ✓ Storefront Wallet transfer succeeded: GHS 5.00 (500 pesewas) credited with ledger entry\n");

    // -------------------------------------------------------------------------
    // Step 6: Test Overview API Aggregates
    // -------------------------------------------------------------------------
    console.log("Step 6: Verifying Agent Affiliate Overview & Pricing Aggregates...");
    const rootOverview = await getAgentAffiliateOverview(rootAgent.id);
    assert.strictEqual(rootOverview.directSubAgentsCount, 1, "Root has 1 direct sub-agent (Sub-Agent A)");
    assert.strictEqual(rootOverview.totalNetworkAgentsCount, 3, "Root has 3 total network agents across 3 levels (A, B, C)");
    assert.strictEqual(rootOverview.affiliateBalance, 0.0, "Current affiliate balance must be 0.00");
    assert.strictEqual(rootOverview.storefrontBalance, 5.0, "Storefront balance must be 5.00");
    assert.strictEqual(rootOverview.hasStorefront, true, "hasStorefront must be true");
    assert.strictEqual(rootOverview.mainBalance, 110.0, "Main balance must be 110.00");
    assert.strictEqual(rootOverview.withdrawals.length, 4, "Root must have 4 withdrawal/transfer records");

    const agentAOverview = await getAgentAffiliateOverview(subAgentA.id);
    assert.strictEqual(agentAOverview.directSubAgentsCount, 1, "Agent A has 1 direct sub-agent (Sub-Agent B)");

    const pricingSheet = await getAgentAffiliatePricingSheet(rootAgent.id);
    const configuredItem = pricingSheet.find((p) => p.packageId === testPkg.id);
    assert.strictEqual(configuredItem?.subAgentWholesalePrice, 12.0);
    assert.strictEqual(configuredItem?.profitMargin, 2.0);

    console.log("   ✓ Overview data, downline count, and pricing sheet verified\n");

    console.log("==================================================================");
    console.log("🎉 ALL E2E AFFILIATE & WALLET TESTS PASSED WITH 100% SUCCESS!");
    console.log("==================================================================");
  } finally {
    // Cleanup test data to keep database completely clean
    console.log("\nCleaning up test records from database...");
    if (testOrders.length > 0) {
      await prisma.orderStatusHistory.deleteMany({ where: { orderId: { in: testOrders } } });
      await prisma.affiliateCommission.deleteMany({ where: { originOrderId: { in: testOrders } } });
      await prisma.order.deleteMany({ where: { id: { in: testOrders } } });
    }
    if (testUsers.length > 0) {
      await prisma.storefrontWallet.deleteMany({ where: { userId: { in: testUsers } } });
      await prisma.storefront.deleteMany({ where: { userId: { in: testUsers } } });
      await prisma.affiliateWithdrawal.deleteMany({ where: { userId: { in: testUsers } } });
      await prisma.affiliatePackagePrice.deleteMany({ where: { agentId: { in: testUsers } } });
      await prisma.walletTransaction.deleteMany({ where: { userId: { in: testUsers } } });
      await prisma.user.deleteMany({ where: { id: { in: testUsers } } });
    }
    if (testPackages.length > 0) {
      await prisma.priceTier.deleteMany({ where: { gbAmount: { in: [99.0] } } });
      await prisma.dataPackage.deleteMany({ where: { id: { in: testPackages } } });
    }
    console.log("✓ Cleanup finished cleanly.\n");
  }
}

runE2ETests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ E2E TEST FAILED:", err);
    process.exit(1);
  });
