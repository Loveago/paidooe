import { BrandLogo } from "@/components/brand-logo";
import { Wrench } from "lucide-react";

export default function MaintenancePage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] dark:bg-[#090B10] p-6 text-center text-[#0F172A] dark:text-[#F8FAFC] selection:bg-[#4F46E5] selection:text-white">
      <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#FFFFFF] dark:bg-[#11141D] p-8 shadow-xs space-y-6">
        <div className="flex justify-center">
          <BrandLogo size="sm" showTagline={true} />
        </div>

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#4F46E5]/20 dark:border-[#6366F1]/30 bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#818CF8]">
          <Wrench className="h-6 w-6" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            System Maintenance
          </h1>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
            We are currently undergoing scheduled maintenance to improve our systems.
            Please check back later.
          </p>
        </div>

        <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#252B3B] flex items-center justify-center gap-2 text-xs text-[#475569] dark:text-[#94A3B8]">
          <span className="h-2 w-2 rounded-full bg-[#0D9488] dark:bg-[#14B8A6]" />
          <span>Toppify Platform Operations</span>
        </div>
      </div>
    </div>
  );
}
