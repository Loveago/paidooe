"use client";

import * as React from "react";
import { X, Wallet, Info, MessageCircle, Send } from "lucide-react";

interface PaymentUnavailableModalProps {
  open: boolean;
  onClose: () => void;
  gatewayName?: string;
  headerTitle?: string;
  title?: string;
  message?: string;
}

export function PaymentUnavailableModal({
  open,
  onClose,
  gatewayName = "Paystack",
  headerTitle = "Top Up Wallet",
  title,
  message,
}: PaymentUnavailableModalProps) {
  const [waNumber, setWaNumber] = React.useState("");
  const [telegramRaw, setTelegramRaw] = React.useState("");
  const [redirectChannel, setRedirectChannel] = React.useState<"whatsapp" | "telegram">("whatsapp");
  const [isSubAgent, setIsSubAgent] = React.useState(false);
  const [uplineContactUrl, setUplineContactUrl] = React.useState("");

  React.useEffect(() => {
    if (!open) return;
    fetch("/api/chat/support-links", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setIsSubAgent(Boolean(d?.isSubAgent));
        setUplineContactUrl(String(d?.uplineContactUrl || "").trim());
        setWaNumber(String(d?.whatsappNumber || "").trim());
        setTelegramRaw(String(d?.telegramUrl || "").trim());
        setRedirectChannel(d?.unavailableRedirectChannel === "telegram" ? "telegram" : "whatsapp");
      })
      .catch(() => {});
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const cleanDigits = (() => {
    const d = waNumber.replace(/\D/g, "");
    if (!d) return "";
    if (d.startsWith("0") && d.length === 10) return `233${d.slice(1)}`;
    return d;
  })();
  const waHref = cleanDigits
    ? `https://wa.me/${cleanDigits}?text=${encodeURIComponent(
        `Hello Admin, ${gatewayName} payment is currently unavailable. Please assist me with my wallet top-up.`
      )}`
    : "";
  const telegramHref = telegramRaw
    ? telegramRaw.startsWith("@")
      ? `https://t.me/${telegramRaw.slice(1)}`
      : /^https?:\/\//i.test(telegramRaw)
        ? telegramRaw
        : `https://${telegramRaw}`
    : "";
  const useTelegram = !isSubAgent && redirectChannel === "telegram";
  const ctaHref = isSubAgent
    ? uplineContactUrl
    : useTelegram
      ? telegramHref
      : waHref;
  const ctaLabel = isSubAgent
    ? uplineContactUrl
      ? "Contact Your Agent on WhatsApp"
      : "Contact your agent"
    : useTelegram
      ? "Contact Admin on Telegram"
      : "Contact Admin on WhatsApp";
  const ctaClass = useTelegram
    ? "bg-[#0284C7] hover:bg-[#0369A1]"
    : "bg-[#16A34A] hover:bg-[#15803D]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-unavailable-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xl dark:border-[#252B3B] dark:bg-[#11141D]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[#1D4ED8] dark:text-[#60A5FA]">
            <Wallet className="h-5 w-5 shrink-0" />
            <h2 className="text-lg font-bold tracking-tight">{headerTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Soft Blue Info Card */}
        <div className="mt-5 rounded-xl border border-blue-100 bg-[#EFF6FF] px-6 py-8 text-center dark:border-blue-500/20 dark:bg-blue-950/30">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#2563EB] text-white shadow-sm">
            <Info className="h-6 w-6 stroke-[2.5]" />
          </div>

          <h3
            id="payment-unavailable-title"
            className="mt-4 text-lg font-bold text-[#1E3A8A] dark:text-blue-200"
          >
            {title || `${gatewayName} Payment Unavailable`}
          </h3>

          <p className="mt-2 text-sm leading-relaxed text-[#1E40AF]/85 dark:text-blue-200/80">
            {isSubAgent
              ? `${gatewayName} payment is currently disabled. Please contact your agent for assistance.`
              : message ||
                `${gatewayName} payment is currently disabled. Please contact the administrator for wallet top-up assistance.`}
          </p>

          {ctaHref ? (
            <a
              href={ctaHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`mt-6 flex w-full items-center justify-center gap-3 rounded-xl px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition active:scale-[0.99] ${ctaClass}`}
            >
              {useTelegram ? (
                <Send className="h-5 w-5 shrink-0" />
              ) : (
                <MessageCircle className="h-5 w-5 shrink-0" />
              )}
              <span>{ctaLabel}</span>
            </a>
          ) : (
            <div className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-5 py-3.5 text-sm font-semibold text-[#1E3A8A] dark:border-blue-500/30 dark:bg-slate-900 dark:text-blue-200">
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>{ctaLabel}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
