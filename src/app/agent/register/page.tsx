import { Suspense } from "react";
import Link from "next/link";
import { ShieldCheck, ArrowLeft } from "lucide-react";
import { AgentRegisterForm } from "@/components/agent/agent-register-form";
import { Spinner } from "@/components/shared";

export default async function AgentRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const { ref } = await searchParams;
  const refCode = (ref || "").trim();

  if (!refCode) {
    return (
      <div className="min-h-screen bg-[#F4FBF8] dark:bg-[#07110E] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-white dark:bg-[#0B1714] p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-[#059669] dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-[#10B981]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Referral Link Required
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            No account yet? Ask your agent for referral program link.
          </p>
          <Link
            href="/agent/login"
            className="mt-6 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] dark:text-[#042319] px-5 text-sm font-semibold text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F4FBF8] dark:bg-[#07110E] flex justify-center items-center">
          <Spinner className="h-7 w-7 text-[#059669] dark:text-[#10B981]" />
        </div>
      }
    >
      <AgentRegisterForm initialRefCode={refCode} />
    </Suspense>
  );
}
