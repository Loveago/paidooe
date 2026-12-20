import * as React from "react";
import { cn } from "@/lib/utils";

type Variant = "default" | "success" | "warning" | "danger" | "info" | "muted" | "brand";

const variants: Record<Variant, string> = {
  default:
    "bg-[#F1F5F9] text-[#0F172A] border-[#E2E8F0] dark:bg-[#1A1F2C] dark:text-[#F8FAFC] dark:border-[#252B3B]",
  success:
    "bg-[#0D9488]/10 text-[#0D9488] border-[#0D9488]/25 dark:text-[#14B8A6] dark:bg-[#14B8A6]/15 dark:border-[#14B8A6]/30",
  warning:
    "bg-[#B45309]/10 text-[#B45309] border-[#B45309]/25 dark:text-[#F59E0B] dark:bg-[#F59E0B]/15 dark:border-[#F59E0B]/30",
  danger:
    "bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/25 dark:text-[#EF4444] dark:bg-[#EF4444]/15 dark:border-[#EF4444]/30",
  info:
    "bg-[#4F46E5]/10 text-[#4F46E5] border-[#4F46E5]/25 dark:text-[#6366F1] dark:bg-[#6366F1]/15 dark:border-[#6366F1]/30",
  muted:
    "bg-[#F1F5F9] text-[#475569] border-[#E2E8F0] dark:bg-[#1A1F2C] dark:text-[#94A3B8] dark:border-[#252B3B]",
  brand:
    "bg-[#4F46E5]/10 text-[#4F46E5] border-[#4F46E5]/25 dark:text-[#6366F1] dark:bg-[#6366F1]/15 dark:border-[#6366F1]/30",
};

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: Variant }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-tight transition-colors",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
