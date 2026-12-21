"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { loginSchema, type LoginInput } from "@/lib/validation";
import { AuthShell, AuthFooterLink } from "@/components/auth/auth-shell";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";
import {
  Mail,
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  // OTP State
  const [step, setStep] = useState<"credentials" | "otp" | "phone-otp">("credentials");
  const [otpTicket, setOtpTicket] = useState<string>("");
  const [otpEmail, setOtpEmail] = useState<string>("");
  const [phoneOtpUserId, setPhoneOtpUserId] = useState<string>("");
  const [phoneOtpNumber, setPhoneOtpNumber] = useState<string>("");
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState<string>("");
  const [verifyingOtp, setVerifyingOtp] = useState<boolean>(false);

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
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        setServerError(json.error ?? "Login failed");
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

      toast("Signed in successfully", "success");
      router.push("/dashboard/send");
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
      toast("Signed in successfully", "success");
      router.push("/dashboard/send");
      router.refresh();
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <AuthShell
      title={step === "credentials" ? "Sign in to your account" : "Enter security code"}
      subtitle={
        step === "credentials"
          ? "Access your Toppify reseller console and wallet"
          : step === "phone-otp"
          ? `Check SMS on ${phoneOtpNumber} for your 6-digit code`
          : `Check ${otpEmail} for your 6-digit passcode`
      }
    >
      <div className="space-y-4">
        {serverError && (
          <div className="rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2.5 text-xs text-red-700 dark:text-red-400">
            {serverError}
          </div>
        )}

        {step === "credentials" ? (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {/* Identifier Input (Email / Username / Phone) */}
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Email, Username, or Phone
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  {...register("email")}
                  type="text"
                  autoComplete="username"
                  placeholder="you@example.com, kwame_99, or 0575097872"
                  className="w-full h-10 rounded-lg bg-[#F8FAFC] dark:bg-[#090B10] border border-[#E2E8F0] dark:border-[#252B3B] pl-9 pr-3 text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#475569]/60 dark:placeholder:text-[#94A3B8]/60 outline-none focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:ring-2 focus:ring-[#4F46E5]/15 dark:focus:ring-[#6366F1]/20 transition-colors"
                />
              </div>
              {errors.email && (
                <p className="text-xs text-red-600 dark:text-red-400">{errors.email.message}</p>
              )}
            </div>

            {/* Password Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-[#4F46E5] hover:text-[#4338CA] dark:text-[#6366F1] dark:hover:text-[#818CF8] hover:underline underline-offset-4"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  {...register("password")}
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••••"
                  className="w-full h-10 rounded-lg bg-[#F8FAFC] dark:bg-[#090B10] border border-[#E2E8F0] dark:border-[#252B3B] pl-9 pr-10 text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#475569]/60 dark:placeholder:text-[#94A3B8]/60 outline-none focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:ring-2 focus:ring-[#4F46E5]/15 dark:focus:ring-[#6366F1]/20 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs text-red-600 dark:text-red-400">{errors.password.message}</p>
              )}
            </div>

            {/* Sign In Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-10 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Spinner className="h-4 w-4 text-white" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2 text-center">
              <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F1F5F9] dark:bg-[#1A1F2C] text-[#4F46E5] dark:text-[#6366F1]">
                <KeyRound className="h-5 w-5" />
              </div>
              {devOtp && (
                <div className="rounded-lg border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-xs font-mono text-amber-800 dark:text-amber-300">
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
              className="w-full h-11 text-center text-lg font-mono tabular-nums tracking-[0.3em] rounded-lg bg-[#F8FAFC] dark:bg-[#090B10] border border-[#E2E8F0] dark:border-[#252B3B] text-[#0F172A] dark:text-[#F8FAFC] outline-none focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:ring-2 focus:ring-[#4F46E5]/15 dark:focus:ring-[#6366F1]/20"
            />

            <button
              type="button"
              onClick={handleVerifyOtp}
              disabled={verifyingOtp || otpCode.length !== 6}
              className="w-full h-10 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {verifyingOtp ? (
                <Spinner className="h-4 w-4 text-white" />
              ) : (
                <span>Verify &amp; Enter Dashboard</span>
              )}
            </button>
          </div>
        )}
      </div>

      <AuthFooterLink
        href="/register"
        prompt="Don't have an account?"
        cta="Create an account"
      />
    </AuthShell>
  );
}
