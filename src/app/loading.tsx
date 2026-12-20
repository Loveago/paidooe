import { BrandMark } from "@/components/brand-logo";

export default function GlobalLoading() {
  return (
    <div className="flex min-h-[60vh] w-full flex-col items-center justify-center bg-[#F8FAFC] dark:bg-[#090B10] p-6">
      <div className="flex flex-col items-center gap-4">
        <div className="relative flex items-center justify-center">
          <div className="h-14 w-14 animate-spin rounded-full border-[3px] border-[#E2E8F0] border-t-[#4F46E5] border-r-[#0D9488] dark:border-[#252B3B] dark:border-t-[#6366F1] dark:border-r-[#14B8A6]" />
          <BrandMark size="xs" className="absolute" />
        </div>
        <div className="h-2.5 w-28 animate-pulse rounded-full bg-[#E2E8F0] dark:bg-[#252B3B]" />
      </div>
    </div>
  );
}
