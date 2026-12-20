"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

/** Right-side drawer panel, styled consistently with the Dialog primitive. */
export function Sheet({ open, onClose, title, description, children, footer, className }: SheetProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          "fixed inset-y-0 right-0 z-10 flex w-full max-w-2xl flex-col border-l border-[#E2E8F0] bg-white shadow-2xl dark:border-[#252B3B] dark:bg-[#11141D]",
          className
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] p-5 dark:border-[#252B3B]">
          <div className="min-w-0">
            {title && <h2 className="font-display text-base font-semibold leading-none text-[#0F172A] dark:text-[#F8FAFC]">{title}</h2>}
            {description && (
              <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94A3B8]">{description}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:text-[#94A3B8] dark:hover:bg-[#1A1F2C] dark:hover:text-[#F8FAFC] dark:focus-visible:ring-[#6366F1]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && (
          <div className="border-t border-[#E2E8F0] p-4 dark:border-[#252B3B]">{footer}</div>
        )}
      </div>
    </div>
  );
}