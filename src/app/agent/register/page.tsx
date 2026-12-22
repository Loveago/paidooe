import { Suspense } from "react";
import { AgentRegisterForm } from "@/components/agent/agent-register-form";
import { Spinner } from "@/components/shared";

export default function AgentRegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F4FBF8] dark:bg-[#07110E] flex justify-center items-center">
          <Spinner className="h-7 w-7 text-[#059669] dark:text-[#10B981]" />
        </div>
      }
    >
      <AgentRegisterForm />
    </Suspense>
  );
}
