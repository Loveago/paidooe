import * as React from "react";
import { cn } from "@/lib/utils";

export function StatCard({
  title,
  value,
  hint,
  icon: Icon,
  className,
}: {
  title: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-5 transition-colors hover:border-[#CBD5E1] dark:border-[#252B3B] dark:bg-[#11141D] dark:hover:border-[#334155]",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
            {title}
          </p>
          <div className="mt-2 break-all font-mono text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {value}
          </div>
          {hint && (
            <div className="mt-2 flex items-center text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              <span className="inline-flex items-center gap-1 rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium text-[#475569] dark:bg-[#1A1F2C] dark:text-[#94A3B8]">
                {hint}
              </span>
            </div>
          )}
        </div>
        {Icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] text-[#4F46E5] dark:border-[#252B3B] dark:bg-[#1A1F2C] dark:text-[#6366F1]">
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-6 dark:border-[#252B3B] dark:bg-[#11141D]/60">
      {Icon && (
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] text-[#475569] dark:border-[#252B3B] dark:bg-[#1A1F2C] dark:text-[#94A3B8]">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <p className="font-display text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">{title}</p>
      {description && (
        <p className="max-w-sm text-xs sm:text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent",
        className
      )}
      role="status"
      aria-label="Loading"
    />
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 pb-1">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-xs sm:text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2.5 flex-wrap">{actions}</div>}
    </div>
  );
}
