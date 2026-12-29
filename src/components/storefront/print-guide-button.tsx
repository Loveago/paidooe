"use client";

import { Printer } from "lucide-react";

export function PrintGuideButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 text-xs font-bold text-white shadow-sm cursor-pointer print:hidden"
    >
      <Printer className="h-3.5 w-3.5" />
      <span>Export to PDF</span>
    </button>
  );
}
