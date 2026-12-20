"use client";

import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  Wallet,
  Send,
  ClipboardList,
  CheckCircle2,
  MessageCircle,
  X,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  HelpCircle,
  ArrowRight,
  Check,
  Zap,
  LayoutDashboard,
  Store,
  Share2,
  RotateCcw,
  ShoppingBag,
  Navigation,
  SkipForward,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface TourStep {
  id: string;
  badge: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  iconBg: string;
  description: string;
  tip: string;
  targetHref: string;
  pageLabel: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "dashboard",
    badge: "Step 1 of 8 • Overview",
    title: "Your Toppify Dashboard",
    icon: LayoutDashboard,
    iconColor: "text-indigo-600 dark:text-indigo-400",
    iconBg: "bg-indigo-500/10 dark:bg-indigo-500/20",
    description:
      "Here is your main command center. Track your available balance, total dispatches, success rate, and sales trends at a glance.",
    tip: "As you click Next, this guide will take you directly to each live page so you can explore it.",
    targetHref: "/dashboard",
    pageLabel: "/dashboard",
  },
  {
    id: "wallet",
    badge: "Step 2 of 8 • Top Up",
    title: "Fund Your Wallet & Top Up",
    icon: Wallet,
    iconColor: "text-teal-600 dark:text-teal-400",
    iconBg: "bg-teal-500/10 dark:bg-teal-500/20",
    description:
      "This is where you deposit funds via Mobile Money (MoMo) or Card before placing orders. Your balance updates in real time once confirmed.",
    tip: "Main wallet balance is reserved for purchasing data bundles and cannot be withdrawn.",
    targetHref: "/dashboard/billing",
    pageLabel: "/dashboard/billing",
  },
  {
    id: "buy-now",
    badge: "Step 3 of 8 • Quick Buy",
    title: "Buy Data Bundles Instantly",
    icon: ShoppingBag,
    iconColor: "text-indigo-600 dark:text-indigo-400",
    iconBg: "bg-indigo-500/10 dark:bg-indigo-500/20",
    description:
      "Use Buy Now for fast single data bundle orders. Pick a carrier (MTN, Telecel, or AT), choose your package, enter the recipient number, and send.",
    tip: "Great for quick individual top-ups directly from your main balance.",
    targetHref: "/dashboard/buy-now",
    pageLabel: "/dashboard/buy-now",
  },
  {
    id: "send",
    badge: "Step 4 of 8 • Bulk Order",
    title: "Place Bulk Data Orders",
    icon: Send,
    iconColor: "text-violet-600 dark:text-violet-400",
    iconBg: "bg-violet-500/10 dark:bg-violet-500/20",
    description:
      "Paste multiple phone numbers with GB (e.g. 0244123456 5gb) or upload an Excel/CSV sheet. We automatically validate and clean every number for you.",
    tip: "Perfect for resellers dispatching dozens or hundreds of orders in one click.",
    targetHref: "/dashboard/send",
    pageLabel: "/dashboard/send",
  },
  {
    id: "orders",
    badge: "Step 5 of 8 • Order History",
    title: "Track Orders in Real-Time",
    icon: ClipboardList,
    iconColor: "text-indigo-600 dark:text-indigo-400",
    iconBg: "bg-indigo-500/10 dark:bg-indigo-500/20",
    description:
      "Monitor pending, processing, and completed orders live. Filter by date or carrier, search any phone number, download receipts, and retry failed dispatches.",
    tip: "Statuses refresh automatically without needing to reload the page.",
    targetHref: "/dashboard/orders",
    pageLabel: "/dashboard/orders",
  },
  {
    id: "storefront",
    badge: "Step 6 of 8 • Storefront",
    title: "Your Branded Storefront",
    icon: Store,
    iconColor: "text-teal-600 dark:text-teal-400",
    iconBg: "bg-teal-500/10 dark:bg-teal-500/20",
    description:
      "Launch and share your own storefront link so customers buy bundles under your brand. All storefront profits go into your withdrawable Storefront Wallet.",
    tip: "Set your custom selling prices and withdraw storefront earnings straight to MoMo.",
    targetHref: "/dashboard/storefront",
    pageLabel: "/dashboard/storefront",
  },
  {
    id: "affiliate",
    badge: "Step 7 of 8 • 3-Level Network",
    title: "Affiliate Network & Wallet",
    icon: Share2,
    iconColor: "text-indigo-600 dark:text-indigo-400",
    iconBg: "bg-indigo-500/10 dark:bg-indigo-500/20",
    description:
      "Refer sub-agents and earn cascading commissions up to 3 levels deep. From your separate Affiliate Wallet, withdraw to MoMo or transfer to your Storefront or Main Wallet.",
    tip: "Only Affiliate and Storefront balances are withdrawable.",
    targetHref: "/dashboard/affiliate",
    pageLabel: "/dashboard/affiliate",
  },
  {
    id: "support",
    badge: "Step 8 of 8 • Reports & Help",
    title: "Order Reports & 24/7 Support",
    icon: MessageCircle,
    iconColor: "text-emerald-600 dark:text-emerald-400",
    iconBg: "bg-emerald-500/10 dark:bg-emerald-500/20",
    description:
      "If a customer didn't receive a bundle, submit a delivery inquiry here. Need quick help anytime? Use the chat widget in the bottom-right corner.",
    tip: "Click the Tour button in the top navigation bar anytime to replay this interactive walkthrough.",
    targetHref: "/dashboard/not-received",
    pageLabel: "/dashboard/not-received",
  },
];

const STORAGE_KEY = "toppify_user_walkthrough_completed_v2";

export function UserWalkthrough({ userName }: { userName?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = React.useState(false);
  const [mode, setMode] = React.useState<"welcome" | "tour" | "completed">("welcome");
  const [currentStep, setCurrentStep] = React.useState(0);

  // Navigate the user to the step's live page whenever the step changes during tour mode
  const goToStep = React.useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(index, TOUR_STEPS.length - 1));
      setCurrentStep(clamped);
      const target = TOUR_STEPS[clamped].targetHref;
      if (pathname !== target) {
        router.push(target);
      }
    },
    [pathname, router]
  );

  // Check if first-time visitor on mount
  React.useEffect(() => {
    try {
      const completed = localStorage.getItem(STORAGE_KEY);
      if (!completed) {
        const timer = setTimeout(() => {
          setMode("welcome");
          setIsOpen(true);
        }, 800);
        return () => clearTimeout(timer);
      }
    } catch {
      // localStorage disabled or unavailable
    }
  }, []);

  // Listen for custom trigger event (e.g. from header "Tour" button)
  React.useEffect(() => {
    const handleOpen = () => {
      setMode("tour");
      setIsOpen(true);
      goToStep(0);
    };

    window.addEventListener("open-user-walkthrough", handleOpen);
    return () => window.removeEventListener("open-user-walkthrough", handleOpen);
  }, [goToStep]);

  const handleClose = React.useCallback(() => {
    setIsOpen(false);
    try {
      localStorage.setItem(STORAGE_KEY, "true");
    } catch {}
  }, []);

  const handleStartTour = () => {
    setMode("tour");
    goToStep(0);
  };

  const handleNext = React.useCallback(() => {
    if (currentStep < TOUR_STEPS.length - 1) {
      goToStep(currentStep + 1);
    } else {
      setMode("completed");
    }
  }, [currentStep, goToStep]);

  const handlePrev = React.useCallback(() => {
    if (currentStep > 0) {
      goToStep(currentStep - 1);
    }
  }, [currentStep, goToStep]);

  const handleFinish = (targetHref?: string) => {
    handleClose();
    if (targetHref && pathname !== targetHref) {
      router.push(targetHref);
    }
  };

  // Keyboard navigation
  React.useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
      } else if (mode === "tour") {
        if (e.key === "ArrowRight") {
          handleNext();
        } else if (e.key === "ArrowLeft") {
          handlePrev();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, mode, handleClose, handleNext, handlePrev]);

  if (!isOpen) return null;

  const step = TOUR_STEPS[currentStep];
  const StepIcon = step?.icon;
  const progressPercent = ((currentStep + 1) / TOUR_STEPS.length) * 100;

  // ── MODE 2: FLOATING INTERACTIVE TOUR (non-blocking so user sees the live page!) ──
  if (mode === "tour" && step) {
    return (
      <div
        className="fixed bottom-20 right-3 left-3 sm:left-auto sm:bottom-6 sm:right-6 z-50 sm:w-[400px] max-h-[75vh] overflow-y-auto animate-in fade-in slide-in-from-bottom-4 duration-200"
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-heading"
      >
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white/95 backdrop-blur-md shadow-2xl shadow-indigo-950/15 dark:border-[#252B3B] dark:bg-[#11141D]/95 dark:text-[#F8FAFC]">
          {/* Progress Bar */}
          <div className="relative h-1.5 w-full bg-[#F1F5F9] dark:bg-[#1A1F2C]">
            <div
              className="h-full bg-gradient-to-r from-[#4F46E5] to-[#0D9488] dark:from-[#6366F1] dark:to-[#14B8A6] transition-all duration-300 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="p-4 sm:p-5 space-y-3 sm:space-y-4">
            {/* Top row: Step badge + live page pill + Skip */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#4F46E5] dark:text-[#6366F1] truncate">
                  {step.badge}
                </span>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1A1F2C] dark:hover:text-[#F8FAFC] cursor-pointer transition-colors"
              >
                <SkipForward className="h-3 w-3" />
                <span>Skip Tour</span>
              </button>
            </div>

            {/* Live Page Indicator */}
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#475569] dark:border-[#252B3B] dark:bg-[#1A1F2C] dark:text-[#94A3B8]">
              <Navigation className="h-3 w-3 text-[#0D9488] dark:text-[#14B8A6]" />
              <span>Now showing:</span>
              <code className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {step.pageLabel}
              </code>
            </div>

            {/* Icon + Title + Description */}
            <div className="flex items-start gap-3.5">
              <div
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                  step.iconBg,
                  step.iconColor
                )}
              >
                <StepIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 id="tour-heading" className="font-display text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {step.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  {step.description}
                </p>
              </div>
            </div>

            {/* Tip */}
            <div className="rounded-xl border border-[#4F46E5]/15 bg-[#4F46E5]/5 px-3 py-2 text-[11px] text-[#0F172A] dark:border-[#6366F1]/20 dark:bg-[#6366F1]/10 dark:text-[#E2E8F0]">
              {step.tip}
            </div>

            {/* Footer Controls */}
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={handlePrev}
                disabled={currentStep === 0}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer",
                  currentStep === 0
                    ? "opacity-30 cursor-not-allowed text-slate-400"
                    : "text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1A1F2C]"
                )}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>

              {/* Step dots */}
              <div className="flex items-center gap-1">
                {TOUR_STEPS.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => goToStep(idx)}
                    aria-label={`Go to step ${idx + 1}: ${s.title}`}
                    className={cn(
                      "h-1.5 rounded-full transition-all cursor-pointer",
                      idx === currentStep
                        ? "w-5 bg-[#4F46E5] dark:bg-[#6366F1]"
                        : "w-1.5 bg-[#E2E8F0] hover:bg-slate-300 dark:bg-[#252B3B] dark:hover:bg-slate-600"
                    )}
                  />
                ))}
              </div>

              <Button
                onClick={handleNext}
                className="h-8 gap-1 bg-gradient-to-r from-[#4F46E5] to-[#0D9488] hover:brightness-110 px-3.5 text-xs font-semibold text-white cursor-pointer"
              >
                <span>{currentStep === TOUR_STEPS.length - 1 ? "Finish" : "Next"}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── MODE 1 (WELCOME) & MODE 3 (COMPLETED) — Centered Dialog ──
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      <div
        className="absolute inset-0 bg-slate-950/65 backdrop-blur-xs transition-opacity"
        onClick={handleClose}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl transition-all duration-300 dark:border-[#252B3B] dark:bg-[#11141D] dark:text-[#F8FAFC]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-heading"
      >
        <div className="h-1 w-full bg-gradient-to-r from-[#4F46E5] to-[#0D9488]" />

        {/* ── MODE 1: WELCOME SCREEN ── */}
        {mode === "welcome" && (
          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#4F46E5] to-[#0D9488] text-white">
                <Sparkles className="h-5 w-5" />
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Skip welcome guide"
                className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#1A1F2C] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 rounded-md bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 px-2.5 py-1 text-xs font-semibold text-[#4F46E5] dark:text-[#6366F1]">
                <Zap className="h-3.5 w-3.5" /> Welcome to Toppify
              </div>
              <h2 id="tour-heading" className="font-display mt-2.5 text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                {userName ? `Welcome, ${userName}` : "Welcome to Toppify"}
              </h2>
              <p className="mt-2 text-sm text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                Take a quick interactive tour — we&apos;ll walk you right to where you top up, buy bundles, send bulk orders, manage your storefront, and earn with the 3-level affiliate network.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 py-1 text-xs">
              <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-[#252B3B] dark:bg-[#1A1F2C]">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
                  <Wallet className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Instant Top Up</div>
                  <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">MoMo & Card</div>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-[#252B3B] dark:bg-[#1A1F2C]">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <Send className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Buy & Bulk Send</div>
                  <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">MTN, Telecel, AT</div>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-[#252B3B] dark:bg-[#1A1F2C]">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
                  <Store className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">Storefront</div>
                  <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">Sell under your brand</div>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 dark:border-[#252B3B] dark:bg-[#1A1F2C]">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Share2 className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">3-Level Affiliate</div>
                  <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">Separate wallet</div>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <Button
                onClick={handleStartTour}
                className="w-full sm:flex-1 h-10 gap-2 bg-gradient-to-r from-[#4F46E5] to-[#0D9488] hover:brightness-110 text-white font-semibold cursor-pointer"
              >
                <span>Start Interactive Tour</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                onClick={handleClose}
                className="w-full sm:w-auto h-10 text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                Skip for now
              </Button>
            </div>
          </div>
        )}

        {/* ── MODE 3: CELEBRATION / COMPLETION SCREEN ── */}
        {mode === "completed" && (
          <div className="p-6 sm:p-8 space-y-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-teal-500/10 text-teal-600 dark:bg-teal-500/20 dark:text-teal-400 shadow-inner">
              <Check className="h-8 w-8 stroke-[3]" />
            </div>

            <div>
              <span className="inline-flex items-center gap-1 rounded-md bg-teal-500/10 px-2.5 py-0.5 text-xs font-semibold text-teal-700 dark:bg-teal-500/15 dark:text-teal-400">
                <Sparkles className="h-3.5 w-3.5" /> Tour Completed
              </span>
              <h2 id="tour-heading" className="font-display mt-2 text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                You&apos;re All Set to Go
              </h2>
              <p className="mt-2 text-sm text-[#475569] dark:text-[#94A3B8]">
                You can replay this interactive tour anytime by clicking the{" "}
                <span className="font-semibold text-[#4F46E5] dark:text-[#6366F1]">Tour</span> button in the top navigation bar.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-left">
              <button
                type="button"
                onClick={() => handleFinish("/dashboard/billing")}
                className="group relative flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 shadow-sm transition-all hover:border-[#4F46E5] hover:shadow-md dark:border-[#252B3B] dark:bg-[#1A1F2C] dark:hover:border-[#6366F1] cursor-pointer"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-[#4F46E5] dark:group-hover:text-[#6366F1]" />
                </div>
                <div className="mt-4">
                  <div className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">Top Up Wallet</div>
                  <div className="text-xs text-[#475569] dark:text-[#94A3B8]">Fund your account via MoMo or Card</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleFinish("/dashboard/buy-now")}
                className="group relative flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 shadow-sm transition-all hover:border-[#4F46E5] hover:shadow-md dark:border-[#252B3B] dark:bg-[#1A1F2C] dark:hover:border-[#6366F1] cursor-pointer"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                    <Send className="h-5 w-5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-[#4F46E5] dark:group-hover:text-[#6366F1]" />
                </div>
                <div className="mt-4">
                  <div className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">Buy Bundles</div>
                  <div className="text-xs text-[#475569] dark:text-[#94A3B8]">Select packages and dispatch</div>
                </div>
              </button>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={handleStartTour}
                className="flex-1 h-11 font-bold gap-2 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Replay Tour
              </Button>
              <Button
                onClick={() => handleFinish()}
                className="flex-1 h-11 bg-gradient-to-r from-[#4F46E5] to-[#0D9488] font-bold text-white hover:brightness-110 cursor-pointer"
              >
                Get Started
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Header trigger button allowing users to reopen the walkthrough at any time. */
export function TourLauncherButton({ className }: { className?: string }) {
  const triggerTour = () => {
    window.dispatchEvent(new CustomEvent("open-user-walkthrough"));
  };

  return (
    <button
      type="button"
      onClick={triggerTour}
      title="Take an interactive tour of Toppify"
      aria-label="Take an interactive tour of Toppify"
      className={cn(
        "group flex h-8 sm:h-7 items-center gap-1.5 rounded-full border border-indigo-300/80 bg-indigo-50/80 px-2 sm:px-2.5 text-[11px] font-bold text-indigo-800 transition-all hover:bg-indigo-100 hover:shadow-xs active:scale-95 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25 cursor-pointer shrink-0",
        className
      )}
    >
      <HelpCircle className="h-3.5 w-3.5 text-indigo-600 transition-transform group-hover:rotate-12 dark:text-indigo-400 shrink-0" />
      <span className="hidden sm:inline">Tour</span>
    </button>
  );
}
