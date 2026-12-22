"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTheme } from "next-themes";
import { loginSchema, type LoginInput } from "@/lib/validation";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";
import {
  Mail,
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Sparkles,
  Sun,
  Moon,
  ShieldCheck,
  ExternalLink,
  Info,
} from "lucide-react";

export default function AgentLoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  // OTP State
  const [step, setStep] = useState<"credentials" | "otp" | "phone-otp">("credentials");
  const [otpTicket, setOtpTicket] = useState("");
  const [otpEmail, setOtpEmail] = useState("");
  const [phoneOtpUserId, setPhoneOtpUserId] = useState("");
  const [phoneOtpNumber, setPhoneOtpNumber] = useState("");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (data: LoginInput) => {
    setServerError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, portal: "agent" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setServerError(json.error ?? "Sign in failed");
        return;
      }

      if (json.requirePhoneOtp) {
        setStep("phone-otp");
        setPhoneOtpUserId(json.userId);
        setPhoneOtpNumber(json.phone);
        setOtpCode("");
        toast("Verification code sent to your phone via SMS", "info");
        return;
      }

      if (json.requireOtp) {
        setStep("otp");
        setOtpTicket(json.otpTicket);
        setOtpEmail(json.email);
        if (json.devOtp) setDevOtp(json.devOtp);
        toast("One-Time Passcode sent to your email", "info");
        return;
      }

      toast("Signed in to Partner Hub", "success");
      router.push("/agent");
      router.refresh();
    } catch {
      setServerError("An unexpected connection error occurred. Please try again.");
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpCode || otpCode.length !== 6) {
      toast("Please enter the 6-digit code", "error");
      return;
    }
    setVerifyingOtp(true);
    try {
      const endpoint = step === "phone-otp" ? "/api/auth/verify-phone-otp" : "/api/auth/verify-otp";
      const payload =
        step === "phone-otp"
          ? { userId: phoneOtpUserId, phone: phoneOtpNumber, code: otpCode }
          : { otpTicket, code: otpCode };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error ?? "OTP verification failed", "error");
        return;
      }
      toast("Signed in to Partner Hub", "success");
      router.push("/agent");
      router.refresh();
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4FBF8] dark:bg-[#07110E] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Link href="/agent/login" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#059669] to-[#0D9488] text-white shadow-sm shadow-emerald-600/25">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Toppify Partner
            </p>
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              Sub-Agent Hub
            </p>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          aria-label="Toggle theme"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200/80 bg-white text-slate-600 hover:border-emerald-400 hover:text-emerald-700 dark:border-emerald-900/70 dark:bg-[#0B1714] dark:text-slate-300 dark:hover:text-emerald-300 transition-colors cursor-pointer"
        >
          {mounted ? (
            resolvedTheme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )
          ) : (
            <Sun className="h-4 w-4 opacity-50" />
          )}
        </button>
      </div>

      {/* Centered Split Auth Card */}
      <div className="flex-1 flex items-center justify-center px-4 pb-12 pt-2">
        <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 overflow-hidden rounded-3xl border border-emerald-200/80 bg-white shadow-xl shadow-emerald-950/5 dark:border-emerald-900/60 dark:bg-[#0B1714]">
          {/* Left Emerald Brand Panel */}
          <div className="hidden md:flex md:col-span-5 flex-col justify-between bg-gradient-to-br from-[#064E3B] via-[#059669] to-[#0D9488] p-8 text-white relative overflow-hidden">
            <div className="absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
            <div className="absolute -bottom-14 -left-14 h-48 w-48 rounded-full bg-teal-300/15 blur-2xl" />

            <div className="relative space-y-5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider backdrop-blur-xs">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Sub-Agent Only</span>
              </div>

              <div className="space-y-2.5">
                <h1 className="font-display text-3xl font-bold leading-tight tracking-tight">
                  Toppify Partner Hub
                </h1>
                <p className="text-sm text-emerald-50/90 leading-relaxed">
                  Your dedicated emerald workspace for bulk data dispatch, storefront management, and affiliate earnings.
                </p>
              </div>
            </div>

            <div className="relative rounded-2xl bg-white/10 p-4 backdrop-blur-xs text-xs text-emerald-50/95 space-y-1.5">
              <p className="font-bold text-white flex items-center gap-1.5">
                <Info className="h-3.5 w-3.5 text-emerald-200" />
                <span>Main Agent or Admin?</span>
              </p>
              <p className="leading-relaxed text-emerald-50/85">
                This portal is exclusively for referred Sub-Agents. Main Agents should sign in at{" "}
                <a
                  href="https://topit9.com/login"
                  className="font-bold text-white underline underline-offset-4"
                >
                  topit9.com
                </a>
                .
              </p>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="md:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
            <div className="mb-6 space-y-1.5">
              <div className="inline-flex md:hidden items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 mb-1">
                <ShieldCheck className="h-3 w-3" />
                <span>Sub-Agent Only</span>
              </div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {step === "credentials" ? "Sub-Agent Sign In" : "Enter security code"}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {step === "credentials"
                  ? "Sign in to access your Toppify Partner Hub"
                  : step === "phone-otp"
                  ? `Check SMS on ${phoneOtpNumber} for your 6-digit code`
                  : `Check ${otpEmail} for your 6-digit passcode`}
              </p>
            </div>

            {serverError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                {serverError}
              </div>
            )}

            {step === "credentials" ? (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="email" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Email, Username, or Phone
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="email"
                      {...register("email")}
                      type="text"
                      autoComplete="username"
                      placeholder="you@example.com, kwame_99, or 0575097872"
                      className="w-full h-11 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-slate-200 dark:border-emerald-900/70 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-[#059669] dark:focus:border-[#10B981] focus:ring-2 focus:ring-emerald-500/15 dark:focus:ring-emerald-400/20 transition-colors"
                    />
                  </div>
                  {errors.email && (
                    <p className="text-xs text-red-600 dark:text-red-400">{errors.email.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="password" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Password
                    </label>
                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-[#059669] hover:text-[#047857] dark:text-[#10B981] hover:underline underline-offset-4"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="password"
                      {...register("password")}
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="••••••••••"
                      className="w-full h-11 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-slate-200 dark:border-emerald-900/70 pl-9 pr-10 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-[#059669] dark:focus:border-[#10B981] focus:ring-2 focus:ring-emerald-500/15 dark:focus:ring-emerald-400/20 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="text-xs text-red-600 dark:text-red-400">{errors.password.message}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-11 rounded-xl bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] dark:text-[#042319] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm shadow-emerald-600/20 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Spinner className="h-4 w-4" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to Partner Hub</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2 text-center">
                  <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-[#059669] dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-[#10B981]">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  {devOtp && (
                    <div className="rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-xs font-mono text-amber-800 dark:text-amber-300">
                      Development OTP: <strong>{devOtp}</strong>
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="w-full h-12 text-center text-lg font-mono tabular-nums tracking-[0.35em] rounded-xl bg-slate-50 dark:bg-[#07110E] border border-slate-200 dark:border-emerald-900/70 text-slate-900 dark:text-white outline-none focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20"
                />

                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  disabled={verifyingOtp || otpCode.length !== 6}
                  className="w-full h-11 rounded-xl bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] dark:text-[#042319] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {verifyingOtp ? (
                    <Spinner className="h-4 w-4" />
                  ) : (
                    <span>Verify &amp; Enter Partner Hub</span>
                  )}
                </button>
              </div>
            )}

            {/* Mobile Notice for Main Agents */}
            <div className="mt-5 md:hidden rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 text-xs text-slate-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-slate-300">
              Main Agents should sign in at{" "}
              <a
                href="https://topit9.com/login"
                className="inline-flex items-center gap-1 font-bold text-[#059669] dark:text-[#10B981] hover:underline"
              >
                topit9.com
                <ExternalLink className="h-3 w-3" />
              </a>
              .
            </div>

            <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500 dark:border-emerald-900/50 dark:text-slate-400">
              New Sub-Agent?{" "}
              <Link href="/agent/register" className="font-semibold text-[#059669] dark:text-[#10B981] hover:underline">
                Create partner account
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
