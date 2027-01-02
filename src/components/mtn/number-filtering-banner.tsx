"use client";

import React, { useEffect, useState } from "react";

interface VerificationStatusPayload {
  verificationEnabled: boolean;
  lastUpdatedAt: string | null;
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function formatBeneficiariesDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = ordinal(d.getDate());
  const month = d.toLocaleString("en-GB", { month: "long" });
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "pm" : "am";
  hours = hours % 12 || 12;
  return `${day} ${month} ${year} @ ${hours}:${minutes}${ampm}`;
}

export function NumberFilteringBanner({ className = "" }: { className?: string }) {
  const [data, setData] = useState<VerificationStatusPayload | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/mtn-verification/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.verificationEnabled) {
          setData(json);
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  if (!data?.verificationEnabled) return null;

  return (
    <div
      className={`rounded-2xl bg-[#111315] text-white px-5 py-4 shadow-md border border-white/10 ${className}`}
    >
      <p className="text-base sm:text-lg font-extrabold leading-snug tracking-tight">
        <span className="text-[#F5C542]">Number Filtering: </span>
        <span className="text-[#7ED957]">Active</span>
      </p>
      <p className="text-base sm:text-lg font-extrabold leading-snug tracking-tight text-[#F5C542] mt-0.5">
        Beneficiaries Update:
      </p>
      <p className="text-sm sm:text-base font-bold italic text-[#7ED957] mt-0.5">
        {data.lastUpdatedAt
          ? formatBeneficiariesDate(data.lastUpdatedAt)
          : "Pending first update"}
      </p>
    </div>
  );
}
