"use client";

import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface BrandProps {
  className?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  showTagline?: boolean;
  href?: string;
  variant?: "default" | "dark" | "light";
  taglineClassName?: string;
}

/**
 * Toppify Geometric Signal-Orbit Mark
 * Upward-stepping signal pillars + orbital beacon arc in Indigo & Teal.
 */
export function BrandMark({
  className,
  size = "md",
  variant = "default",
}: {
  className?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  variant?: "default" | "dark" | "light";
}) {
  const sizeMap = {
    xs: "h-6 w-6",
    sm: "h-8 w-8 sm:h-9 sm:w-9",
    md: "h-9 w-9 sm:h-10 sm:w-10",
    lg: "h-11 w-11 sm:h-12 sm:w-12",
    xl: "h-14 w-14 sm:h-16 sm:w-16",
  };

  const sizePixels = {
    xs: 24,
    sm: 34,
    md: 38,
    lg: 46,
    xl: 60,
  };

  const px = sizePixels[size];

  const indigoFillClass =
    variant === "dark"
      ? "fill-[#6366F1]"
      : variant === "light"
      ? "fill-[#4F46E5]"
      : "fill-[#4F46E5] dark:fill-[#6366F1]";

  const tealFillClass =
    variant === "dark"
      ? "fill-[#14B8A6]"
      : variant === "light"
      ? "fill-[#0D9488]"
      : "fill-[#0D9488] dark:fill-[#14B8A6]";

  const tealStrokeClass =
    variant === "dark"
      ? "stroke-[#14B8A6]"
      : variant === "light"
      ? "stroke-[#0D9488]"
      : "stroke-[#0D9488] dark:stroke-[#14B8A6]";

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center transition-transform hover:scale-105 active:scale-95",
        sizeMap[size],
        className
      )}
      style={{ width: px, height: px, maxWidth: "100%" }}
      aria-label="Toppify"
    >
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full"
        width={px}
        height={px}
        style={{ width: px, height: px, maxWidth: "100%" }}
      >
        {/* Ascending Signal Pillars (Indigo) */}
        <rect x="16" y="58" width="16" height="26" rx="5.5" className={indigoFillClass} />
        <rect x="41" y="42" width="16" height="42" rx="5.5" className={indigoFillClass} />
        <rect x="66" y="26" width="16" height="58" rx="5.5" className={indigoFillClass} />
        {/* Orbital Trajectory Arc & Beacon Node (Teal) */}
        <path
          d="M 15 44 C 24 22, 46 12, 74 14"
          strokeWidth="7"
          strokeLinecap="round"
          className={tealStrokeClass}
        />
        <circle cx="82" cy="15" r="6.5" className={tealFillClass} />
      </svg>
    </div>
  );
}

/**
 * Full Horizontal Brand Logo (Signal-Orbit Mark + "Toppify" + "TELECOM & DATA DISTRIBUTION")
 */
export function BrandLogo({
  className,
  size = "md",
  showTagline = true,
  href,
  variant = "default",
  taglineClassName,
}: BrandProps) {
  const textSize =
    size === "xl"
      ? "text-2xl sm:text-3xl"
      : size === "lg"
      ? "text-xl sm:text-2xl"
      : size === "md"
      ? "text-lg sm:text-xl"
      : size === "xs"
      ? "text-xs sm:text-sm"
      : "text-lg sm:text-xl";

  const taglineSize =
    size === "xl"
      ? "text-[10.5px]"
      : size === "lg"
      ? "text-[9.5px]"
      : size === "md"
      ? "text-[8.5px]"
      : size === "xs"
      ? "text-[6.5px]"
      : "text-[6.5px] sm:text-[8px]";

  const primaryWordClass =
    variant === "dark"
      ? "text-[#F8FAFC]"
      : variant === "light"
      ? "text-[#0F172A]"
      : "text-[#0F172A] dark:text-[#F8FAFC]";

  const accentWordClass =
    variant === "dark"
      ? "text-[#6366F1]"
      : variant === "light"
      ? "text-[#4F46E5]"
      : "text-[#4F46E5] dark:text-[#6366F1]";

  const taglineColorClass =
    variant === "dark"
      ? "text-[#94A3B8]"
      : variant === "light"
      ? "text-[#475569]"
      : "text-[#475569] dark:text-[#94A3B8]";

  const content = (
    <div
      className={cn(
        "inline-flex shrink-0 items-center gap-2 sm:gap-2.5 select-none",
        className
      )}
    >
      <BrandMark size={size} variant={variant} />
      <div className="flex flex-col justify-center min-w-0">
        <div className="flex items-center leading-none">
          <span className={cn("font-display font-bold tracking-[-0.03em]", primaryWordClass, textSize)}>
            Topp
          </span>
          <span className={cn("font-display font-bold tracking-[-0.03em]", accentWordClass, textSize)}>
            ify
          </span>
        </div>
        {showTagline && (
          <span
            className={cn(
              "mt-0.5 font-semibold uppercase tracking-[0.06em] sm:tracking-[0.14em] block truncate max-w-[140px] xs:max-w-[170px] sm:max-w-none leading-none",
              taglineColorClass,
              taglineSize,
              taglineClassName
            )}
          >
            Telecom &amp; Data Distribution
          </span>
        )}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="inline-flex transition-transform hover:scale-[1.01] active:scale-[0.99]">
        {content}
      </Link>
    );
  }

  return content;
}
