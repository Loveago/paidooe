"use client";

import React, { useEffect, useState } from "react";
import { X, ExternalLink } from "lucide-react";

interface PopupProps {
  storefrontSlug: string;
  popup: {
    enabled: boolean;
    title: string;
    message: string;
    imageUrl: string | null;
    buttonLabel: string;
    buttonUrl: string;
    updatedAt: string;
  };
}

export function StorefrontPopupModal({ storefrontSlug, popup }: PopupProps) {
  const [open, setOpen] = useState(false);

  const storageKey = `sf_popup_dismissed:${storefrontSlug}:${popup.updatedAt}`;

  useEffect(() => {
    if (!popup.enabled) return;
    if (!popup.title && !popup.message && !popup.imageUrl) return;
    try {
      if (sessionStorage.getItem(storageKey) === "1") return;
    } catch {}
    setOpen(true);
  }, [popup.enabled, popup.title, popup.message, popup.imageUrl, storageKey]);

  if (!open) return null;

  const dismiss = () => {
    setOpen(false);
    try {
      sessionStorage.setItem(storageKey, "1");
    } catch {}
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
      onClick={dismiss}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close notification"
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 transition cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {popup.imageUrl && (
          <div className="w-full max-h-64 overflow-hidden bg-slate-100 dark:bg-slate-800">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={popup.imageUrl}
              alt={popup.title || "Store announcement"}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        <div className="p-6 space-y-3 text-center">
          {popup.title && (
            <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
              {popup.title}
            </h3>
          )}
          {popup.message && (
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {popup.message}
            </p>
          )}
          <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
            {popup.buttonUrl ? (
              <a
                href={popup.buttonUrl}
                onClick={dismiss}
                target={popup.buttonUrl.startsWith("http") ? "_blank" : undefined}
                rel={popup.buttonUrl.startsWith("http") ? "noreferrer" : undefined}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-5 text-xs font-bold text-white transition"
              >
                <span>{popup.buttonLabel || "Learn More"}</span>
                {popup.buttonUrl.startsWith("http") && <ExternalLink className="h-3.5 w-3.5" />}
              </a>
            ) : (
              <button
                type="button"
                onClick={dismiss}
                className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 px-5 text-xs font-bold text-white transition cursor-pointer"
              >
                {popup.buttonLabel || "Got it"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
