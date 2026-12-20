"use client";

import * as React from "react";
import { Megaphone, X } from "lucide-react";

interface AnnouncementBarProps {
  text?: string | null;
  className?: string;
}

export function AnnouncementBar({ text, className }: AnnouncementBarProps) {
  const [content, setContent] = React.useState<string | null>(text ?? null);
  const [dismissed, setDismissed] = React.useState(false);

  React.useEffect(() => {
    setContent(text ?? null);
    if (text) {
      try {
        const isDismissed = sessionStorage.getItem(`announcement_dismissed_${encodeURIComponent(text)}`);
        if (isDismissed === "true") {
          setDismissed(true);
        } else {
          setDismissed(false);
        }
      } catch {
        // ignore
      }
    }
  }, [text]);

  // Listen for custom announcement update events if dispatched dynamically
  React.useEffect(() => {
    const handleUpdate = (e: any) => {
      if (e.detail?.announcement !== undefined) {
        setContent(e.detail.announcement);
        setDismissed(false);
      }
    };
    window.addEventListener("site-announcement-update", handleUpdate);
    return () => window.removeEventListener("site-announcement-update", handleUpdate);
  }, []);

  if (!content || !content.trim() || dismissed) {
    return null;
  }

  const trimmed = content.trim();

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(`announcement_dismissed_${encodeURIComponent(trimmed)}`, "true");
    } catch {
      // ignore
    }
  };

  const bannerCopies = trimmed.length > 100 ? 1 : 2;
  const bannerDurationSec = Math.max(
    22,
    Math.round((trimmed.length * bannerCopies + 45) * 0.18)
  );

  return (
    <div
      className={`banner-container relative z-40 overflow-hidden bg-gradient-to-r from-[#4F46E5] via-[#4338CA] to-[#0D9488] dark:from-[#11141D] dark:via-[#11141D] dark:to-[#1A1F2C] text-white border-b border-[#4338CA]/40 dark:border-[#252B3B] select-none ${className || ""}`}
      role="region"
      aria-label="Site announcement"
    >
      <div className="relative flex w-full items-center py-1.5 sm:py-2 px-3 overflow-hidden">
        {/* Left Notice Badge */}
        <div className="hidden sm:flex items-center gap-1.5 shrink-0 pr-3 border-r border-white/20 dark:border-[#252B3B] z-10 bg-[#4F46E5] dark:bg-[#11141D] pl-1">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#2DD4BF] opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#2DD4BF]" />
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#99F6E4] dark:text-[#14B8A6]">
            <Megaphone className="h-3 w-3" />
            <span>Notice</span>
          </span>
        </div>

        {/* Continuous sliding marquee text */}
        <div className="flex-1 overflow-hidden relative">
          <div
            className="animate-banner-slide py-0.5 text-xs sm:text-sm font-semibold tracking-wide text-white flex items-center"
            style={{ animationDuration: `${bannerDurationSec}s` }}
          >
            <span className="inline-flex items-center gap-3 px-6 text-indigo-50 dark:text-[#F8FAFC]">
              <span className="text-[#5EEAD4] dark:text-[#14B8A6]">⚡</span>
              <span>{trimmed}</span>
              {bannerCopies > 1 && (
                <>
                  <span className="text-white/40 font-bold">·</span>
                  <span className="text-[#5EEAD4] dark:text-[#14B8A6]">📢</span>
                  <span>{trimmed}</span>
                </>
              )}
            </span>
          </div>
        </div>

        {/* Dismiss button */}
        <div className="shrink-0 pl-2 z-10 bg-gradient-to-l from-[#0D9488] via-[#0D9488]/95 dark:from-[#1A1F2C] dark:via-[#1A1F2C]/95 to-transparent flex items-center">
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss announcement"
            className="p-1 rounded-lg text-teal-100 dark:text-[#94A3B8] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Dismiss announcement"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
