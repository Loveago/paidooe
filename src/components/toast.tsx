"use client";

import * as React from "react";
import { CheckCircle2, XCircle, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastKind = "success" | "error" | "info";
interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

const ToastContext = React.createContext<{
  toast: (message: string, kind?: ToastKind) => void;
}>({ toast: () => {} });

export function useToast() {
  return React.useContext(ToastContext);
}

const icons: Record<ToastKind, React.ReactNode> = {
  success: <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0D9488] dark:text-[#14B8A6]" />,
  error: <XCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />,
  info: <Info className="h-5 w-5 shrink-0 text-[#4F46E5] dark:text-[#6366F1]" />,
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<Toast[]>([]);
  const counter = React.useRef(0);

  const dismiss = React.useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = React.useCallback((message: string, kind: ToastKind = "success") => {
    const id = ++counter.current;
    setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
    const duration = kind === "error" ? 6000 : 4500;
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        style={{ contain: "layout paint", transform: "translate3d(0, 0, 0)" }}
        className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-[200] flex w-full max-w-md flex-col gap-2 px-4"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === "error" ? "alert" : "status"}
            className={cn(
              "pointer-events-auto flex items-start gap-3 rounded-2xl border bg-white px-4 py-3.5 text-xs sm:text-sm font-semibold text-[#0F172A] shadow-2xl transition-all duration-200 ease-out dark:bg-[#11141D] dark:text-[#F8FAFC]",
              t.kind === "success" &&
                "border-emerald-300 bg-emerald-50/95 text-emerald-950 dark:border-emerald-500/40 dark:bg-[#0D1F1A]/95 dark:text-emerald-100",
              t.kind === "error" &&
                "border-rose-300 bg-rose-50/95 text-rose-950 dark:border-rose-500/40 dark:bg-[#231015]/95 dark:text-rose-100",
              t.kind === "info" &&
                "border-indigo-300 bg-indigo-50/95 text-indigo-950 dark:border-indigo-500/40 dark:bg-[#12172A]/95 dark:text-indigo-100"
            )}
          >
            <div className="mt-0.5">{icons[t.kind]}</div>
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 opacity-60 transition hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
