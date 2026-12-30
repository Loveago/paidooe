"use client";

import React, { useEffect, useState } from "react";
import { Download, Share, PlusSquare, Smartphone, X, CheckCircle2 } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function InstallAppPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Register minimal Service Worker so Android/Desktop fire beforeinstallprompt
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => null);
    }

    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) {
      setInstalled(true);
      setReady(true);
      return;
    }

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    // Remember minimized state only for current session so the banner stays persistent on return
    try {
      if (sessionStorage.getItem("pwa_install_minimized") === "1") {
        setMinimized(true);
      }
    } catch {}

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowGuideModal(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    setReady(true);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  if (!ready || installed) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setInstalled(true);
        }
        setDeferredPrompt(null);
      } catch {
        setShowGuideModal(true);
      }
      return;
    }
    // iOS Safari & browsers without native prompt -> show step-by-step Add to Home Screen popup
    setShowGuideModal(true);
  };

  const minimize = () => {
    setMinimized(true);
    try {
      sessionStorage.setItem("pwa_install_minimized", "1");
    } catch {}
  };

  const expand = () => {
    setMinimized(false);
    try {
      sessionStorage.removeItem("pwa_install_minimized");
    } catch {}
  };

  return (
    <>
      {/* Persistent bottom banner (or compact floating Install App pill when minimized) */}
      {minimized ? (
        <button
          type="button"
          onClick={expand}
          className="fixed bottom-20 left-3 sm:bottom-4 sm:left-4 z-[90] inline-flex items-center gap-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white shadow-xl shadow-indigo-600/30 border border-indigo-400/40 transition cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Install App</span>
        </button>
      ) : (
        <div className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:bottom-4 z-[90] sm:max-w-sm">
          <div className="flex items-center gap-3 rounded-2xl border border-indigo-500/30 bg-slate-900/95 p-3 text-white shadow-2xl backdrop-blur-md">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon-192.png"
              alt="Toppify App"
              className="h-11 w-11 shrink-0 rounded-xl border border-white/15 bg-white object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black tracking-tight truncate">
                Install Toppify App
              </p>
              <p className="text-[11px] text-slate-300 leading-tight">
                {isIos
                  ? "Add to your iPhone Home Screen for fast access."
                  : isAndroid
                    ? "Get the full app experience on your Android screen."
                    : "Install on your phone or desktop for instant access."}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex h-8 items-center gap-1 rounded-xl bg-indigo-500 hover:bg-indigo-400 px-3 text-[11px] font-bold text-white transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Install
              </button>
              <button
                type="button"
                onClick={minimize}
                aria-label="Minimize install banner"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step-by-Step Guide Modal (iOS Safari / Android fallback / Desktop) */}
      {showGuideModal && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icon-192.png"
                  alt="Toppify"
                  className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700"
                />
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    Install Toppify on Your Device
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isIos ? "iPhone / iPad (Safari)" : isAndroid ? "Android Chrome" : "Browser App Setup"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIos ? (
              <ol className="space-y-3 text-xs text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    1
                  </span>
                  <span>
                    Tap the <strong>Share</strong> icon{" "}
                    <Share className="inline h-3.5 w-3.5 text-indigo-500 -mt-0.5" /> at the bottom of Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    2
                  </span>
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>{" "}
                    <PlusSquare className="inline h-3.5 w-3.5 text-indigo-500 -mt-0.5" />.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    3
                  </span>
                  <span>
                    Tap <strong>Add</strong> in the top-right corner — Toppify appears on your Home Screen!
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-xs text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    1
                  </span>
                  <span>
                    Tap your browser&apos;s menu button (<strong>⋮</strong> or <strong>⋯</strong>) in the top corner.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    2
                  </span>
                  <span>
                    Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>{" "}
                    <Smartphone className="inline h-3.5 w-3.5 text-indigo-500 -mt-0.5" />.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    3
                  </span>
                  <span>
                    Confirm <strong>Install</strong> — launch Toppify straight from your home screen!{" "}
                    <CheckCircle2 className="inline h-3.5 w-3.5 text-emerald-500 -mt-0.5" />
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="h-10 w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
