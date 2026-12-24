"use client";

import * as React from "react";

const CHECK_INTERVAL_MS = 15_000; // throttle interaction checks to at most once every 15s

/**
 * Monitors the active user's session status on the client.
 * If the admin blocks, freezes, deletes, or revokes the user's account,
 * any scroll, click, focus, or tab switch immediately logs them out
 * cleanly via /api/auth/force-logout (clearing cookies, no refresh loop).
 */
export function SessionGuard({ agentMode = false }: { agentMode?: boolean }) {
  const lastCheckRef = React.useRef<number>(0);
  const loggingOutRef = React.useRef<boolean>(false);

  React.useEffect(() => {
    const checkSession = async (force = false) => {
      if (loggingOutRef.current) return;
      const now = Date.now();
      if (!force && now - lastCheckRef.current < CHECK_INTERVAL_MS) return;
      lastCheckRef.current = now;

      try {
        const res = await fetch("/api/auth/me", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (res.status === 401) {
          loggingOutRef.current = true;
          const dest = agentMode
            ? "/api/auth/force-logout?target=agent"
            : "/api/auth/force-logout";
          window.location.replace(dest);
        }
      } catch {
        // Ignore transient network errors so users aren't kicked offline briefly
      }
    };

    const onInteraction = () => {
      void checkSession(false);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkSession(true);
      }
    };

    const onFocus = () => {
      void checkSession(true);
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("scroll", onInteraction, { passive: true });
    window.addEventListener("pointerdown", onInteraction, { passive: true });
    window.addEventListener("keydown", onInteraction, { passive: true });

    // Light initial heartbeat + periodic check even when idle
    const timer = window.setTimeout(() => void checkSession(true), 2000);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkSession(true);
      }
    }, CHECK_INTERVAL_MS);

    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("scroll", onInteraction);
      window.removeEventListener("pointerdown", onInteraction);
      window.removeEventListener("keydown", onInteraction);
    };
  }, [agentMode]);

  return null;
}
