import * as React from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatGHS } from "@/lib/types";
import {
  Zap,
  ShoppingCart,
  ShieldCheck,
  BarChart3,
  Plus,
  ChevronRight,
  Headphones,
  Wallet,
  CheckCircle2,
  ArrowUpRight,
  Clock,
  RotateCcw,
  XCircle,
  Ban,
  Hourglass,
  TrendingUp,
} from "lucide-react";
import { DashboardSalesChart } from "@/components/dashboard/dashboard-sales-chart";
import { WithdrawalExcessAlertModal } from "@/components/wallet/withdrawal-excess-alert-modal";

export const dynamic = "force-dynamic";

function getStatusPillClass(status: string) {
  switch (status) {
    case "SUCCESS":
    case "COMPLETED":
      return "bg-[#15803D]/10 text-[#15803D] dark:bg-[#22C55E]/15 dark:text-[#22C55E] border-[#15803D]/20 dark:border-[#22C55E]/30";
    case "PENDING":
    case "PROCESSING":
      return "bg-[#B45309]/10 text-[#B45309] dark:bg-[#F59E0B]/15 dark:text-[#F59E0B] border-[#B45309]/20 dark:border-[#F59E0B]/30";
    case "FAILED":
    case "CANCELLED":
    case "REFUNDED":
      return "bg-[#DC2626]/10 text-[#DC2626] dark:bg-[#EF4444]/15 dark:text-[#EF4444] border-[#DC2626]/20 dark:border-[#EF4444]/30";
    default:
      return "bg-[#F1F5F9] text-[#475569] dark:bg-[#1A1F2C] dark:text-[#94A3B8] border-[#E2E8F0] dark:border-[#252B3B]";
  }
}

function getNetworkAccent(network: string) {
  switch (network) {
    case "MTN":
      return "bg-[#F59E0B]/15 text-[#B45309] dark:text-[#F59E0B] border-[#F59E0B]/30";
    case "TELECEL":
      return "bg-[#DC2626]/10 text-[#DC2626] dark:text-[#EF4444] border-[#DC2626]/25";
    case "AIRTELTIGO":
      return "bg-[#4F46E5]/10 text-[#4F46E5] dark:text-[#6366F1] border-[#4F46E5]/25";
    default:
      return "bg-[#F1F5F9] text-[#475569] dark:bg-[#1A1F2C] dark:text-[#94A3B8] border-[#E2E8F0] dark:border-[#252B3B]";
  }
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const orderScope =
    user.role === "ADMIN" || user.role === "MANAGER" ? {} : { userId: user.id };

  const [
    statusGroups,
    userBalance,
    recentOrders,
    popularPackages,
  ] = await Promise.all([
    prisma.order.groupBy({
      by: ["status"],
      where: orderScope,
      _count: { _all: true },
      _sum: { amount: true },
    }),
    user.balance,
    prisma.order.findMany({
      where: orderScope,
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.dataPackage.findMany({
      where: { active: true, network: "MTN" },
      orderBy: { gbAmount: "asc" },
      take: 4,
    }),
  ]);

  const counts: Record<string, number> = {};
  const sums: Record<string, number> = {};
  let totalOrders = 0;
  for (const g of statusGroups) {
    const c = g._count._all;
    counts[g.status] = c;
    sums[g.status] = Number(g._sum.amount || 0);
    totalOrders += c;
  }

  const totalSales = (sums["SUCCESS"] ?? 0) + (sums["COMPLETED"] ?? 0);
  const completedOrders = (counts["SUCCESS"] ?? 0) + (counts["COMPLETED"] ?? 0);
  const processingOrders = counts["PROCESSING"] ?? 0;
  const failedOrders = counts["FAILED"] ?? 0;
  const refundedOrders = counts["REFUNDED"] ?? 0;
  const pendingOrders = counts["PENDING"] ?? 0;
  const cancelledOrders = counts["CANCELLED"] ?? 0;

  return (
    <div className="space-y-5">
      {/* ── COMPACT HEADER BAR ────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              Welcome back, {user.username || user.name || "Partner"}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#15803D]/25 dark:border-[#22C55E]/30 bg-[#15803D]/8 dark:bg-[#22C55E]/12 px-2 py-0.5 text-[10px] font-semibold text-[#15803D] dark:text-[#22C55E]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#15803D] dark:bg-[#22C55E]" />
              Live
            </span>
          </div>
          <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-0.5">
            Monitor bundle dispatches, wallet liquidity, and carrier throughput on Toppify.
            {user.createdAt && (
              <span className="ml-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                · Member since{" "}
                <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  {new Date(user.createdAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/dashboard/send"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] hover:bg-[#F1F5F9] dark:hover:bg-[#1A1F2C] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] transition-colors"
          >
            <ShoppingCart className="h-3.5 w-3.5 text-[#475569] dark:text-[#94A3B8]" />
            <span>Bulk Order</span>
          </Link>
          <Link
            href="/dashboard/buy-now"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Buy Bundle</span>
          </Link>
          <Link
            href="/dashboard/afa"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 hover:bg-[#F59E0B]/20 px-3 py-2 text-xs font-semibold text-[#B45309] dark:text-[#F59E0B] transition-colors"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>MTN AFA</span>
          </Link>
        </div>
      </div>

      {/* ── FINTECH KPI STRIP (8 COMPACT METRICS) ─────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-3 sm:p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[#475569] dark:text-[#94A3B8]">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">Total Sales</span>
            <TrendingUp className="h-3.5 w-3.5 text-[#15803D] dark:text-[#22C55E]" />
          </div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC] truncate">
            {formatGHS(totalSales)}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-3 sm:p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[#475569] dark:text-[#94A3B8]">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">Total Orders</span>
            <ShoppingCart className="h-3.5 w-3.5 text-[#4F46E5] dark:text-[#6366F1]" />
          </div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
            {totalOrders.toLocaleString()}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-3 sm:p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[#475569] dark:text-[#94A3B8]">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">Delivered</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D] dark:text-[#22C55E]" />
          </div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#15803D] dark:text-[#22C55E]">
            {completedOrders.toLocaleString()}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-3 sm:p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[#475569] dark:text-[#94A3B8]">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">Processing</span>
            <Clock className="h-3.5 w-3.5 text-[#D97706] dark:text-[#F59E0B]" />
          </div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#B45309] dark:text-[#F59E0B]">
            {processingOrders.toLocaleString()}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-3 sm:p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[#475569] dark:text-[#94A3B8]">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">Failed</span>
            <XCircle className="h-3.5 w-3.5 text-[#DC2626] dark:text-[#EF4444]" />
          </div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#DC2626] dark:text-[#EF4444]">
            {failedOrders.toLocaleString()}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-3 sm:p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[#475569] dark:text-[#94A3B8]">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">Refunded</span>
            <RotateCcw className="h-3.5 w-3.5 text-[#DC2626] dark:text-[#EF4444]" />
          </div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#DC2626] dark:text-[#EF4444]">
            {refundedOrders.toLocaleString()}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-3 sm:p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[#475569] dark:text-[#94A3B8]">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">Undelivered</span>
            <Hourglass className="h-3.5 w-3.5 text-[#D97706] dark:text-[#F59E0B]" />
          </div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#B45309] dark:text-[#F59E0B]">
            {pendingOrders.toLocaleString()}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-3 sm:p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[#475569] dark:text-[#94A3B8]">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider">Cancelled</span>
            <Ban className="h-3.5 w-3.5 text-[#475569] dark:text-[#94A3B8]" />
          </div>
          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#475569] dark:text-[#94A3B8]">
            {cancelledOrders.toLocaleString()}
          </div>
        </div>
      </div>

      {/* ── MAIN 12-COL GRID ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT COLUMN (8 COLS): CHART + RECENT ORDERS + POPULAR BUNDLES */}
        <div className="lg:col-span-8 space-y-5">
          {/* Sales / Dispatch Chart Card */}
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-5">
            <DashboardSalesChart />
          </div>

          {/* Denser Recent Orders Table */}
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#252B3B]">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  Recent Orders
                </h2>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Latest bundle dispatches and settlement statuses
                </p>
              </div>
              <Link
                href="/dashboard/orders"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#4F46E5] dark:text-[#6366F1] hover:underline"
              >
                <span>View all</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {recentOrders.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C]/60 text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                      <th className="py-2.5 px-4">Order</th>
                      <th className="py-2.5 px-3">Recipient</th>
                      <th className="py-2.5 px-3">Network</th>
                      <th className="py-2.5 px-3">Data</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#252B3B] text-xs">
                    {recentOrders.map((order) => (
                      <tr
                        key={order.id}
                        className="hover:bg-[#F8FAFC] dark:hover:bg-[#1A1F2C]/50 transition-colors"
                      >
                        <td className="py-2.5 px-4 font-mono tabular-nums text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          #{order.id}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                          {order.phoneNumber}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${getNetworkAccent(order.network)}`}
                          >
                            {order.network}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                          {order.gbAmount}GB
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                          {formatGHS(order.amount)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${getStatusPillClass(order.status)}`}
                          >
                            {order.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="px-5 py-8 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
                No orders dispatched yet.{" "}
                <Link
                  href="/dashboard/buy-now"
                  className="font-semibold text-[#4F46E5] dark:text-[#6366F1] hover:underline"
                >
                  Place your first order
                </Link>
              </div>
            )}
          </div>

          {/* Popular Bundles Row */}
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  Popular MTN Bundles
                </h3>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Fastest-moving data packages
                </p>
              </div>
              <Link
                href="/dashboard/packages"
                className="text-xs font-semibold text-[#4F46E5] dark:text-[#6366F1] hover:underline flex items-center gap-1"
              >
                <span>All packages</span>
                <span>→</span>
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {popularPackages.length > 0 ? (
                popularPackages.map((pkg) => (
                  <Link
                    key={pkg.id}
                    href={`/dashboard/buy-now?packageId=${pkg.id}&network=${pkg.network}`}
                    className="group rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] p-3 flex items-center justify-between hover:border-[#4F46E5]/50 dark:hover:border-[#6366F1]/50 transition-colors"
                  >
                    <div>
                      <div className="inline-flex items-center rounded-md bg-[#F59E0B]/15 text-[#B45309] dark:text-[#F59E0B] px-1.5 py-0.5 text-[10px] font-mono font-bold">
                        {pkg.gbAmount}GB
                      </div>
                      <div className="text-xs font-mono font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC] mt-1.5">
                        {formatGHS(pkg.retailPriceGHS ?? 10)}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] group-hover:text-[#4F46E5] dark:group-hover:text-[#6366F1] group-hover:translate-x-0.5 transition-all" />
                  </Link>
                ))
              ) : (
                <>
                  {[
                    { gb: 1, price: "GHS 10.00" },
                    { gb: 2, price: "GHS 20.00" },
                    { gb: 5, price: "GHS 50.00" },
                    { gb: 10, price: "GHS 80.00" },
                  ].map((item) => (
                    <Link
                      key={item.gb}
                      href="/dashboard/buy-now?network=MTN"
                      className="group rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] p-3 flex items-center justify-between hover:border-[#4F46E5]/50 dark:hover:border-[#6366F1]/50 transition-colors"
                    >
                      <div>
                        <div className="inline-flex items-center rounded-md bg-[#F59E0B]/15 text-[#B45309] dark:text-[#F59E0B] px-1.5 py-0.5 text-[10px] font-mono font-bold">
                          {item.gb}GB
                        </div>
                        <div className="text-xs font-mono font-bold tabular-nums text-[#0F172A] dark:text-[#F8FAFC] mt-1.5">
                          {item.price}
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] group-hover:text-[#4F46E5] dark:group-hover:text-[#6366F1]" />
                    </Link>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (4 COLS): COMPACT WALLET ACTION CARD + QUICK ACTIONS + SUPPORT */}
        <div className="lg:col-span-4 space-y-5">
          {/* Compact Wallet Action Card */}
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                <Wallet className="h-4 w-4 text-[#4F46E5] dark:text-[#6366F1]" />
                <span>Available Balance</span>
              </div>
              <Link
                href="/dashboard/billing"
                className="inline-flex items-center gap-1 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Top Up</span>
              </Link>
            </div>

            <div className="text-3xl font-bold font-mono tabular-nums tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              {formatGHS(userBalance)}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#E2E8F0] dark:border-[#252B3B]">
              <Link
                href="/dashboard/billing"
                className="flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] py-2 text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#4F46E5]/40 dark:hover:border-[#6366F1]/40 transition-colors"
              >
                <span>Deposit MoMo</span>
              </Link>
              <Link
                href="/dashboard/transactions"
                className="flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] py-2 text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC] hover:border-[#4F46E5]/40 dark:hover:border-[#6366F1]/40 transition-colors"
              >
                <Clock className="h-3.5 w-3.5 text-[#475569] dark:text-[#94A3B8]" />
                <span>Ledger</span>
              </Link>
            </div>
          </div>

          {/* Quick Actions Panel */}
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-5 space-y-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                Quick Actions
              </h3>
            </div>

            <div className="space-y-2">
              <Link
                href="/dashboard/buy-now"
                className="group flex items-center justify-between p-3 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] hover:border-[#4F46E5]/50 dark:hover:border-[#6366F1]/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#6366F1]">
                    <Zap className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      Buy Bundle
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Single recipient dispatch
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] group-hover:text-[#4F46E5] dark:group-hover:text-[#6366F1] group-hover:translate-x-0.5 transition-all" />
              </Link>

              <Link
                href="/dashboard/send"
                className="group flex items-center justify-between p-3 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] hover:border-[#4F46E5]/50 dark:hover:border-[#6366F1]/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#6366F1]">
                    <ShoppingCart className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      Bulk Order
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Paste numbers or CSV upload
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] group-hover:text-[#4F46E5] dark:group-hover:text-[#6366F1] group-hover:translate-x-0.5 transition-all" />
              </Link>

              <Link
                href="/dashboard/mtn-verification"
                className="group flex items-center justify-between p-3 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] hover:border-[#D97706]/50 dark:hover:border-[#F59E0B]/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#D97706]/10 dark:bg-[#F59E0B]/15 text-[#D97706] dark:text-[#F59E0B]">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      MTN Verification
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Check subscriber eligibility
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] group-hover:text-[#D97706] dark:group-hover:text-[#F59E0B] group-hover:translate-x-0.5 transition-all" />
              </Link>

              <Link
                href="/dashboard/reports"
                className="group flex items-center justify-between p-3 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] hover:border-[#4F46E5]/50 dark:hover:border-[#6366F1]/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F1F5F9] dark:bg-[#11141D] text-[#0F172A] dark:text-[#F8FAFC] border border-[#E2E8F0] dark:border-[#252B3B]">
                    <BarChart3 className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      Analytics &amp; Reports
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Export &amp; track settlement
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] group-hover:text-[#4F46E5] dark:group-hover:text-[#6366F1] group-hover:translate-x-0.5 transition-all" />
              </Link>
            </div>
          </div>

          {/* Carrier Dispatch Card */}
          <div className="rounded-xl border border-[#D97706]/30 dark:border-[#F59E0B]/30 bg-[#D97706]/5 dark:bg-[#F59E0B]/10 p-5 space-y-3">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#B45309] dark:text-[#F59E0B]">
                Direct Carrier Route
              </span>
              <h4 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                MTN Data Bundles
              </h4>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Wholesale rates with automated delivery confirmation.
              </p>
            </div>

            <Link
              href="/dashboard/buy-now?network=MTN"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] dark:bg-[#F59E0B] dark:hover:bg-[#D97706] text-white dark:text-[#090B10] font-semibold text-xs px-3.5 py-2 transition-colors"
            >
              <span>Order MTN</span>
              <span>→</span>
            </Link>
          </div>

          {/* Support Card */}
          <Link
            href="/admin/chat"
            className="group flex items-center justify-between p-4 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] hover:border-[#4F46E5]/40 dark:hover:border-[#6366F1]/40 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#6366F1]">
                <Headphones className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  Need assistance?
                </div>
                <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  Contact Toppify Support Desk
                </div>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] group-hover:text-[#4F46E5] dark:group-hover:text-[#6366F1] group-hover:translate-x-0.5 transition-all" />
          </Link>
        </div>
      </div>
      <WithdrawalExcessAlertModal source="any" />
    </div>
  );
}
