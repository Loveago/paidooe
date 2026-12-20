"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Sun, Moon } from "lucide-react";

export function AuthThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="h-8 w-8 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D]" />
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#475569] transition-colors hover:border-[#4F46E5]/40 hover:text-[#0F172A] dark:border-[#252B3B] dark:bg-[#11141D] dark:text-[#94A3B8] dark:hover:border-[#6366F1]/40 dark:hover:text-[#F8FAFC] cursor-pointer"
    >
      {isDark ? (
        <Moon className="h-4 w-4 text-[#6366F1]" />
      ) : (
        <Sun className="h-4 w-4 text-[#0D9488]" />
      )}
    </button>
  );
}
