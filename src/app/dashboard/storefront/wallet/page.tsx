import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { requireActiveStorefront, ensureWallet, fromPesewas } from "@/lib/storefront";
import { getWithdrawalSettings, canBypassMinWithdrawal } from "@/lib/withdrawal-settings";
import { WithdrawalExcessAlertModal } from "@/components/wallet/withdrawal-excess-alert-modal";
import { WithdrawalForm } from "./withdrawal-form";
import { TransferToMainCard } from "./transfer-to-main-card";
import { WalletWithdrawalsView } from "@/components/storefront/wallet-withdrawals-view";
import { WalletTransfersView } from "@/components/storefront/wallet-transfers-view";
import { WalletLedgerView } from "@/components/storefront/wallet-ledger-view";
import { Wallet, History, ArrowDownToLine, DollarSign } from "lucide-react";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function StorefrontWalletPage({
  searchParams,
}: {
  searchParams?: Promise<{ wdPage?: string; trPage?: string; txPage?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const wdPage = Math.max(1, parseInt(resolvedParams.wdPage || "1", 10));
  const trPage = Math.max(1, parseInt(resolvedParams.trPage || "1", 10));
  const txPage = Math.max(1, parseInt(resolvedParams.txPage || "1", 10));
  const wdPageSize = 10;
  const trPageSize = 10;
  const txPageSize = 15;

  const user = await requireUser();
  const storefront = await requireActiveStorefront(user.id);
  const wallet = await ensureWallet(user.id);

  const [
    transactions,
    totalTransactions,
    transfers,
    totalTransfers,
    transfersAgg,
    withdrawals,
    totalWithdrawals,
    approvedSum,
    pending,
    wdSettings,
  ] = await Promise.all([
    prisma.storefrontWalletTransaction.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: "desc" },
      skip: (txPage - 1) * txPageSize,
      take: txPageSize,
    }),
    prisma.storefrontWalletTransaction.count({
      where: { walletId: wallet.id },
    }),
    prisma.storefrontWalletTransaction.findMany({
      where: { walletId: wallet.id, reference: { startsWith: "TRF-SF-MAIN-" } },
      orderBy: { createdAt: "desc" },
      skip: (trPage - 1) * trPageSize,
      take: trPageSize,
    }),
    prisma.storefrontWalletTransaction.count({
      where: { walletId: wallet.id, reference: { startsWith: "TRF-SF-MAIN-" } },
    }),
    prisma.storefrontWalletTransaction.aggregate({
      where: { walletId: wallet.id, reference: { startsWith: "TRF-SF-MAIN-" } },
      _sum: { amount: true },
    }),
    prisma.storefrontWithdrawal.findMany({
      where: { userId: user.id },
      orderBy: { requestedAt: "desc" },
      skip: (wdPage - 1) * wdPageSize,
      take: wdPageSize,
    }),
    prisma.storefrontWithdrawal.count({
      where: { userId: user.id },
    }),
    prisma.storefrontWithdrawal.aggregate({
      where: { userId: user.id, status: "APPROVED" },
      _sum: { amount: true },
    }),
    prisma.storefrontWithdrawal.findFirst({ where: { userId: user.id, status: "PENDING" } }),
    getWithdrawalSettings(),
  ]);

  // Resolve underlying orderId for commission ledger rows (e.g. CT-ST-00035 -> seq 35)
  const commissionSeqs = Array.from(
    new Set(
      transactions
        .filter((t) => t.type.startsWith("COMMISSION") && t.reference)
        .map((t) => {
          const m = t.reference!.match(/-ST-0*(\d+)$/i);
          return m ? Number(m[1]) : NaN;
        })
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  );
  const matchingStoreOrders =
    commissionSeqs.length > 0
      ? await prisma.storefrontOrder.findMany({
          where: { storefrontId: storefront.id, seq: { in: commissionSeqs } },
          select: { seq: true, underlyingOrderId: true, paymentReference: true },
        })
      : [];
  const storeOrderBySeq = new Map(matchingStoreOrders.map((o) => [o.seq, o]));

  return (
    <div className="space-y-6">
      <WithdrawalExcessAlertModal source="storefront" />
      <div className="relative overflow-hidden rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-600/25 dark:border-indigo-500/30 bg-indigo-600/10 dark:bg-indigo-500/15 px-3 py-0.5 text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400 animate-pulse" />
                Reseller Treasury &amp; Settlements
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">· MoMo Direct Clearing</span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Commissions &amp; Payout Wallet
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              Track real-time earnings from public storefront sales, monitor pending margin clearance, and disburse instant withdrawals directly to your Mobile Money account.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Withdrawable Funds" value={wallet.balance} accent="text-[#15803D] dark:text-[#22C55E]" />
        <StatCard label="Pending Clearing" value={wallet.pendingBalance} accent="text-amber-500 dark:text-amber-400" />
        <StatCard label="Total Payouts Disbursed" value={approvedSum._sum.amount ?? 0} accent="text-cyan-600 dark:text-cyan-400" />
        <StatCard label="Cumulative Profit" value={wallet.balance + wallet.pendingBalance + (approvedSum._sum.amount ?? 0)} accent="text-slate-900 dark:text-white" />
      </div>

      <TransferToMainCard
        availablePesewas={wallet.balance}
        mainBalanceGHS={user.balance}
        disabled={storefront.status !== "ENABLED"}
      />

      <WithdrawalForm
        available={wallet.balance}
        pending={!!pending}
        pendingDetails={
          pending
            ? {
                amountGHS: fromPesewas(pending.amount),
                feeGHS: fromPesewas(pending.fee ?? 100),
                netAmountGHS: fromPesewas(pending.netAmount ?? pending.amount - (pending.fee ?? 100)),
                network: pending.network,
                momoNumber: pending.momoNumber,
                accountName: pending.accountName,
                reference: pending.reference ?? `BP-WD-${String(pending.seq).padStart(5, "0")}`,
                requestedAt: pending.requestedAt.toISOString(),
              }
            : null
        }
        disabled={storefront.status !== "ENABLED"}
        feeType={wdSettings.feeType}
        feePercent={wdSettings.feePercent}
        feeFixedGHS={wdSettings.feeFixedGHS}
        minWithdrawalGHS={wdSettings.minWithdrawalGHS}
        maxWithdrawalGHS={wdSettings.maxWithdrawalGHS}
        minWithdrawalPercent={wdSettings.minWithdrawalPercent}
        minWithdrawalBypassed={canBypassMinWithdrawal(user.id, wdSettings)}
        balanceTierFeeEnabled={wdSettings.balanceTierFeeEnabled}
        withdrawalsEnabled={wdSettings.enabled}
      />

      <section>
        <WalletWithdrawalsView
          withdrawals={withdrawals.map((w) => ({
            id: w.id,
            seq: w.seq,
            reference: w.reference ?? `BP-WD-${String(w.seq).padStart(5, "0")}`,
            amount: w.amount,
            fee: w.fee ?? 100,
            netAmount: w.netAmount ?? Math.max(0, w.amount - (w.fee ?? 100)),
            network: w.network,
            momoNumber: w.momoNumber,
            accountName: w.accountName,
            status: w.status,
            adminNote: w.adminNote,
            requestedAt: w.requestedAt.toISOString(),
          }))}
          total={totalWithdrawals}
          page={wdPage}
          pageSize={wdPageSize}
        />
      </section>

      <section>
        <WalletTransfersView
          transfers={transfers.map((tr) => ({
            id: tr.id,
            reference: tr.reference ?? tr.id,
            amount: Math.abs(tr.amount),
            balanceBefore: tr.balanceBefore,
            balanceAfter: tr.balanceAfter,
            description: tr.description,
            createdAt: tr.createdAt.toISOString(),
          }))}
          total={totalTransfers}
          totalAmountPesewas={Math.abs(transfersAgg._sum.amount ?? 0)}
          page={trPage}
          pageSize={trPageSize}
        />
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">
            Commission Clearance Ledger ({totalTransactions})
          </h2>
        </div>
        <WalletLedgerView
          transactions={transactions.map((t) => {
            const seqMatch =
              t.type.startsWith("COMMISSION") && t.reference
                ? t.reference.match(/-ST-0*(\d+)$/i)
                : null;
            const seq = seqMatch ? Number(seqMatch[1]) : null;
            const linked = seq ? storeOrderBySeq.get(seq) : undefined;
            return {
              id: t.id,
              type: t.type,
              amount: t.amount,
              balanceBefore: t.balanceBefore,
              balanceAfter: t.balanceAfter,
              pendingBefore: t.pendingBefore,
              pendingAfter: t.pendingAfter,
              reference: t.reference,
              description: t.description,
              createdAt: t.createdAt.toISOString(),
              orderId: linked?.underlyingOrderId ?? null,
              orderRef: linked?.paymentReference ?? null,
            };
          })}
          total={totalTransactions}
          page={txPage}
          pageSize={txPageSize}
        />
      </section>
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: number; accent: string }) {
  return (
    <div className="rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-5 shadow-xl flex flex-col justify-between">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`mt-3 font-mono text-2xl font-black tabular-nums tracking-tight ${accent}`}>
        GHS {fromPesewas(value).toFixed(2)}
      </p>
    </div>
  );
}
