import { Suspense } from "react";
import { AgentRegisterForm } from "@/components/agent/agent-register-form";
import { Spinner } from "@/components/shared";

export default async function AgentReferralRegisterPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const decodedCode = decodeURIComponent(code || "").trim();

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F4FBF8] dark:bg-[#07110E] flex justify-center items-center">
          <Spinner className="h-7 w-7 text-[#059669] dark:text-[#10B981]" />
        </div>
      }
    >
      <AgentRegisterForm initialRefCode={decodedCode} />
    </Suspense>
  );
}
