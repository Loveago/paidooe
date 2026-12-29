"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import {
  registerSchema,
  normalizeSignupPhone,
  type RegisterInput,
} from "@/lib/validation";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";
import {
  User,
  AtSign,
  Mail,
  Phone,
  MessageCircle,
  Lock,
  Ticket,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  CreditCard,
  ExternalLink,
  AlertTriangle,
  Sparkles,
  Sun,
  Moon,
  ShieldCheck,
  Store,
  TrendingUp,
} from "lucide-react";

interface SignupFeeInfo {
  enabled: boolean;
  amount: number;
  currency: string;
  description: string;
  paystackConfigured: boolean;
}

const inputCls =
  "w-full h-11 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-slate-200 dark:border-emerald-900/70 pl-9 pr-3 text-base sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-[#059669] dark:focus:border-[#10B981] focus:ring-2 focus:ring-emerald-500/15 dark:focus:ring-emerald-400/20 transition-colors";

export function AgentRegisterForm({
  initialRefCode = "",
}: {
  initialRefCode?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [signupCodeMode, setSignupCodeMode] = useState<"DISABLED" | "OPTIONAL" | "REQUIRED">("OPTIONAL");
  const [codeStatus, setCodeStatus] = useState<{ checked: boolean; valid: boolean; message?: string } | null>(null);
  const [validatingCode, setValidatingCode] = useState(false);
  const [signupFee, setSignupFee] = useState<SignupFeeInfo | null>(null);
  const [registrationClosed, setRegistrationClosed] = useState(false);
  const [redirectingPayment, setRedirectingPayment] = useState<{ url: string; amount: number } | null>(null);
  const [smsVerification, setSmsVerification] = useState<{ userId: string; phone: string } | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [editingPhone, setEditingPhone] = useState(false);
  const [newPhoneInput, setNewPhoneInput] = useState("");
  const [changingPhone, setChangingPhone] = useState(false);
  const [availabilityErrors, setAvailabilityErrors] = useState<{
    username?: string | null;
    email?: string | null;
    phone?: string | null;
  }>({});

  const checkAvailability = async (field: "username" | "email" | "phone", value: string) => {
    const clean = value.trim();
    if (!clean || (field === "username" && clean.length < 3) || (field === "phone" && clean.replace(/\D/g, "").length < 9) || (field === "email" && !clean.includes("@"))) {
      setAvailabilityErrors((prev) => ({ ...prev, [field]: null }));
      return;
    }
    try {
      const res = await fetch("/api/auth/check-availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field, value: clean }),
      });
      const json = await res.json();
      if (res.ok) {
        setAvailabilityErrors((prev) => ({
          ...prev,
          [field]: json.available ? null : json.message || `This ${field} is already taken.`,
        }));
      }
    } catch {}
  };

  const handleChangeSignupPhone = async () => {
    if (!smsVerification) return;
    const clean = normalizeSignupPhone(newPhoneInput);
    if (clean.replace(/\D/g, "").length < 9) {
      setServerError("Enter a valid 10-digit Ghana phone number.");
      return;
    }
    setServerError(null);
    setChangingPhone(true);
    try {
      const res = await fetch("/api/auth/change-signup-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: smsVerification.userId,
          oldPhone: smsVerification.phone,
          newPhone: clean,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setServerError(json.error || "Failed to update phone number.");
        return;
      }
      setSmsVerification({ userId: smsVerification.userId, phone: json.phone || clean });
      setEditingPhone(false);
      setOtpCode("");
      setResendCooldown(60);
      toast(`Verification code sent to ${json.phone || clean}`, "success");
    } catch {
      setServerError("Connection error while updating phone number.");
    } finally {
      setChangingPhone(false);
    }
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const queryRef =
    searchParams.get("ref") ||
    searchParams.get("code") ||
    searchParams.get("aff") ||
    searchParams.get("affiliate") ||
    searchParams.get("invite") ||
    "";
  const lockedRefCode = (initialRefCode || queryRef).trim();
  const isRefLocked = lockedRefCode.length > 0;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    mode: "onChange",
    defaultValues: {
      firstName: "",
      lastName: "",
      username: "",
      email: "",
      phone: "",
      whatsappNumber: "",
      password: "",
      confirmPassword: "",
      signupCode: lockedRefCode,
      ref: lockedRefCode,
    },
  });

  useEffect(() => {
    if (lockedRefCode) {
      setValue("ref", lockedRefCode);
      setValue("signupCode", lockedRefCode);
    }
  }, [lockedRefCode, setValue]);

  const enteredCode = watch("signupCode");
  const watchedPassword = watch("password") || "";
  const watchedUsername = watch("username") || "";
  const watchedEmail = watch("email") || "";
  const watchedPhone = watch("phone") || "";
  const hasAvailabilityError = Boolean(
    availabilityErrors.username || availabilityErrors.email || availabilityErrors.phone
  );

  useEffect(() => {
    const clean = watchedUsername.trim();
    if (clean.length < 3) return;
    const t = setTimeout(() => {
      void checkAvailability("username", clean);
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedUsername]);

  useEffect(() => {
    const clean = watchedEmail.trim();
    if (!clean.includes("@") || !clean.includes(".")) return;
    const t = setTimeout(() => {
      void checkAvailability("email", clean);
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedEmail]);

  useEffect(() => {
    const clean = watchedPhone.trim();
    if (clean.replace(/\D/g, "").length < 10) return;
    const t = setTimeout(() => {
      void checkAvailability("phone", clean);
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedPhone]);

  useEffect(() => {
    fetch("/api/auth/registration-settings")
      .then((r) => r.json())
      .then((data) => {
        if (data.signupCodeMode) setSignupCodeMode(data.signupCodeMode);
        if (data.allowRegistration === false) setRegistrationClosed(true);
        if (data.signupFee) setSignupFee(data.signupFee);
      })
      .catch(() => {
        fetch("/api/auth/signup-code-mode")
          .then((r) => r.json())
          .then((data) => {
            if (data.mode) setSignupCodeMode(data.mode);
          })
          .catch(() => {});
      });
  }, []);

  useEffect(() => {
    const codeToValidate = (lockedRefCode || enteredCode || "").trim();
    if (!codeToValidate) {
      setCodeStatus(null);
      return;
    }

    const timer = setTimeout(async () => {
      setValidatingCode(true);
      try {
        const res = await fetch(`/api/auth/validate-code?code=${encodeURIComponent(codeToValidate)}`);
        const data = await res.json();
        setCodeStatus({
          checked: true,
          valid: !!data.valid,
          message: data.valid
            ? data.message || "Valid partner referral code"
            : data.message || "Invalid or expired referral code",
        });
      } catch {
        setCodeStatus(null);
      } finally {
        setValidatingCode(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [enteredCode, lockedRefCode]);

  const onSubmit = async (data: RegisterInput) => {
    setServerError(null);
    const effectiveRef = (lockedRefCode || data.signupCode || data.ref || "").trim();
    if (!effectiveRef) {
      setServerError("A valid referral code is required to create a subagent account.");
      return;
    }
    if (codeStatus?.checked && !codeStatus.valid) {
      setServerError(codeStatus.message || "Please enter a valid referral code.");
      return;
    }

    const payload: RegisterInput = lockedRefCode
      ? { ...data, ref: lockedRefCode, signupCode: lockedRefCode, isAgentRegistration: true }
      : { ...data, ref: effectiveRef, signupCode: effectiveRef, isAgentRegistration: true };

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setServerError(json.error ?? "Registration failed");
        return;
      }

      if (json.requiresPhoneVerification && json.userId && json.phone) {
        setSmsVerification({ userId: json.userId, phone: json.phone });
        setResendCooldown(60);
        toast("Verification code sent to your phone via SMS!", "info");
        return;
      }

      if (json.requiresPayment && json.authorizationUrl) {
        setRedirectingPayment({
          url: json.authorizationUrl,
          amount: json.amount || signupFee?.amount || 0,
        });
        toast("Account registered! Redirecting to Paystack for activation...", "info");
        setTimeout(() => {
          window.location.href = json.authorizationUrl;
        }, 1000);
        return;
      }

      toast("Welcome to Toppify Partner Hub!", "success");
      router.push("/agent");
      router.refresh();
    } catch {
      setServerError("An unexpected connection error occurred. Please try again.");
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsVerification) return;
    const clean = otpCode.replace(/\D/g, "");
    if (clean.length !== 6) {
      setServerError("Enter the 6-digit verification code sent to your phone.");
      return;
    }
    setServerError(null);
    setVerifyingOtp(true);
    try {
      const res = await fetch("/api/auth/verify-phone-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: smsVerification.userId,
          phone: smsVerification.phone,
          code: clean,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setServerError(json.error || "Invalid verification code.");
        return;
      }
      toast("Phone number verified! Welcome to Toppify Partner Hub!", "success");
      router.push("/agent");
      router.refresh();
    } catch {
      setServerError("Connection error while verifying code. Please try again.");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (!smsVerification || resendCooldown > 0) return;
    setServerError(null);
    setResendingOtp(true);
    try {
      const res = await fetch("/api/auth/resend-phone-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: smsVerification.userId,
          phone: smsVerification.phone,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setServerError(json.error || "Failed to resend verification code.");
        return;
      }
      setResendCooldown(60);
      toast("A new SMS verification code has been sent!", "success");
    } catch {
      setServerError("Connection error while resending code.");
    } finally {
      setResendingOtp(false);
    }
  };

  const hasFee = signupFee?.enabled && signupFee.amount > 0;
  const usernameDigitCount = (watchedUsername.match(/\d/g) || []).length;

  return (
    <div className="min-h-screen bg-[#F4FBF8] dark:bg-[#07110E] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Subtle Top Bar */}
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

      {/* Main Layout */}
      <div className="flex-1 flex items-center justify-center px-3 sm:px-4 pb-10 pt-2">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-2xl sm:rounded-3xl border border-emerald-200/80 bg-white shadow-xl shadow-emerald-950/5 dark:border-emerald-900/60 dark:bg-[#0B1714]">
          {/* Left Emerald Recruitment Panel */}
          <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-gradient-to-br from-[#064E3B] via-[#059669] to-[#0D9488] p-8 text-white relative overflow-hidden">
            <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
            <div className="absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-teal-300/15 blur-2xl" />

            <div className="relative space-y-6">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider backdrop-blur-xs">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Partner Enrollment</span>
              </div>

              <div className="space-y-2.5">
                <h1 className="font-display text-3xl font-bold leading-tight tracking-tight">
                  Become a Toppify Sub-Agent
                </h1>
                <p className="text-sm text-emerald-50/90 leading-relaxed">
                  Launch your own data bundle storefront, process bulk orders in seconds, and earn recurring commissions across your affiliate network.
                </p>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex items-start gap-3 rounded-2xl bg-white/10 p-3.5 backdrop-blur-xs">
                  <Store className="h-5 w-5 text-emerald-200 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold">Personal Storefront</p>
                    <p className="text-[11px] text-emerald-50/80">
                      Get your custom link at buydata.topiphy.com/your-store
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-2xl bg-white/10 p-3.5 backdrop-blur-xs">
                  <TrendingUp className="h-5 w-5 text-emerald-200 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold">Instant Commissions</p>
                    <p className="text-[11px] text-emerald-50/80">
                      Track your affiliate earnings and withdraw directly to MoMo
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative border-t border-white/15 pt-5 text-xs text-emerald-50/85">
              Already a Sub-Agent?{" "}
              <Link href="/agent/login" className="font-bold text-white underline underline-offset-4">
                Sign in to Partner Hub
              </Link>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="lg:col-span-7 p-5 sm:p-8">
            <div className="mb-5">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {smsVerification ? "Verify your phone number" : "Create Sub-Agent account"}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {smsVerification
                  ? `Enter the 6-digit SMS code sent to ${smsVerification.phone}`
                  : "Register below to access the Toppify Partner Hub"}
              </p>
            </div>

            {smsVerification ? (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                {serverError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                    {serverError}
                  </div>
                )}

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-3 text-xs text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-100 leading-relaxed">
                  A 6-digit verification code was sent via SMS to{" "}
                  <strong className="font-mono">{smsVerification.phone}</strong>. It expires in 10 minutes.
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="otpCode" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Verification Code
                  </label>
                  <input
                    id="otpCode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                    className="w-full h-12 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-slate-200 dark:border-emerald-900/70 px-3 text-center text-xl font-mono font-bold tracking-[0.4em] text-slate-900 dark:text-white outline-none focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={verifyingOtp || otpCode.length !== 6}
                  className="w-full h-11 rounded-xl bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] dark:text-[#042319] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {verifyingOtp ? (
                    <>
                      <Spinner className="h-4 w-4" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify &amp; Enter Hub</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <div className="flex flex-col items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendingOtp || resendCooldown > 0}
                    className="text-xs font-semibold text-[#059669] dark:text-[#10B981] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {resendingOtp
                      ? "Sending..."
                      : resendCooldown > 0
                      ? `Resend SMS in ${resendCooldown}s`
                      : "Resend verification code"}
                  </button>

                  {!editingPhone ? (
                    <button
                      type="button"
                      onClick={() => {
                        setNewPhoneInput(smsVerification.phone);
                        setServerError(null);
                        setEditingPhone(true);
                      }}
                      className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer"
                    >
                      &larr; Wrong number? Go back and change phone number
                    </button>
                  ) : (
                    <div className="w-full mt-2 space-y-2 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#07110E] p-3 text-left">
                      <label className="block text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                        Enter new phone number
                      </label>
                      <input
                        type="tel"
                        value={newPhoneInput}
                        onChange={(e) => setNewPhoneInput(normalizeSignupPhone(e.target.value))}
                        placeholder="0551234567"
                        className="w-full h-9 rounded-lg border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0B1714] px-3 text-sm font-mono text-slate-900 dark:text-white outline-none focus:border-[#059669]"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={changingPhone}
                          onClick={handleChangeSignupPhone}
                          className="h-9 flex-1 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          {changingPhone ? "Updating..." : "Update & Send Code"}
                        </button>
                        <button
                          type="button"
                          disabled={changingPhone}
                          onClick={() => setEditingPhone(false)}
                          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-emerald-900/70 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </form>
            ) : (
              <>
                {redirectingPayment && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
                    <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0B1714] p-6 shadow-2xl border border-emerald-200 dark:border-emerald-900/70 text-center space-y-4">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-[#059669] dark:text-[#10B981]">
                        <Spinner className="h-6 w-6" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                          Redirecting to Paystack…
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                          Complete the activation fee of{" "}
                          <strong className="font-mono font-bold text-slate-900 dark:text-white">
                            GHS {redirectingPayment.amount.toFixed(2)}
                          </strong>{" "}
                          to activate your Sub-Agent account.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          window.location.href = redirectingPayment.url;
                        }}
                        className="w-full h-10 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <span>Proceed to Paystack</span>
                        <ExternalLink className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {registrationClosed ? (
                  <div className="rounded-2xl border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-6 text-center text-xs text-amber-900 dark:text-amber-200 space-y-2">
                    <AlertTriangle className="mx-auto h-6 w-6 text-amber-600 dark:text-amber-400" />
                    <p className="font-bold text-sm text-slate-900 dark:text-white">
                      Registrations are currently closed
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">
                      New sub-agent sign-ups are temporarily paused. Please check back later.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
                    <input type="hidden" {...register("ref")} />

                    {serverError && (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                        {serverError}
                      </div>
                    )}

                    {/* Locked Referral Badge */}
                    {isRefLocked && (
                      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-300/80 bg-emerald-50/90 px-3.5 py-2.5 dark:border-emerald-700/60 dark:bg-emerald-950/60">
                        <div className="flex items-center gap-2 min-w-0">
                          <Lock className="h-4 w-4 text-[#059669] dark:text-[#10B981] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-emerald-950 dark:text-emerald-100">
                              Sponsor Referral Locked
                            </p>
                            <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 truncate">
                              {codeStatus?.checked
                                ? codeStatus.message
                                : "You will join under this partner agent"}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-wider text-emerald-800 dark:border-emerald-700 dark:bg-[#07110E] dark:text-emerald-300">
                          {lockedRefCode}
                        </span>
                      </div>
                    )}

                    {hasFee && (
                      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3 text-xs space-y-1 dark:border-emerald-900/60 dark:bg-emerald-950/40">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold flex items-center gap-1.5 text-slate-900 dark:text-white">
                            <CreditCard className="h-4 w-4 text-[#059669] dark:text-[#10B981]" />
                            {signupFee.description || "Partner Activation Fee"}
                          </span>
                          <span className="rounded-md bg-white dark:bg-[#07110E] border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-xs font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
                            GHS {signupFee.amount.toFixed(2)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          A one-time fee is required. You will be redirected to Paystack after submitting.
                        </p>
                      </div>
                    )}

                    {/* First & Last Name */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="firstName" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                          First name
                        </label>
                        <div className="relative">
                          <User className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="firstName"
                            {...register("firstName")}
                            type="text"
                            autoComplete="given-name"
                            placeholder="e.g. Kwame"
                            className={inputCls}
                          />
                        </div>
                        {errors.firstName && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">{errors.firstName.message}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="lastName" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Last name
                        </label>
                        <div className="relative">
                          <User className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="lastName"
                            {...register("lastName")}
                            type="text"
                            autoComplete="family-name"
                            placeholder="e.g. Mensah"
                            className={inputCls}
                          />
                        </div>
                        {errors.lastName && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">{errors.lastName.message}</p>
                        )}
                      </div>
                    </div>

                    {/* Username */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label htmlFor="username" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Username
                        </label>
                        <span className="text-[10px] font-mono text-slate-400">
                          {watchedUsername.length}/15 · {usernameDigitCount}/4 digits
                        </span>
                      </div>
                      <div className="relative">
                        <AtSign className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="username"
                          {...register("username", {
                            onChange: (e) => {
                              const normalized = e.target.value.toLowerCase().replace(/\s+/g, "");
                              setValue("username", normalized, { shouldValidate: true });
                              setAvailabilityErrors((prev) => ({ ...prev, username: null }));
                            },
                            onBlur: (e) => {
                              void checkAvailability("username", e.target.value);
                            },
                          })}
                          type="text"
                          autoComplete="username"
                          placeholder="e.g. kwame_99"
                          maxLength={15}
                          className={`${inputCls} lowercase font-mono`}
                        />
                      </div>
                      {(errors.username || availabilityErrors.username) && (
                        <p className="text-[11px] text-red-600 dark:text-red-400">
                          {errors.username?.message || availabilityErrors.username}
                        </p>
                      )}
                    </div>

                    {/* Email */}
                    <div className="space-y-1">
                      <label htmlFor="email" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Email address
                      </label>
                      <div className="relative">
                        <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="email"
                          {...register("email", {
                            onChange: () => {
                              setAvailabilityErrors((prev) => ({ ...prev, email: null }));
                            },
                            onBlur: (e) => {
                              void checkAvailability("email", e.target.value);
                            },
                          })}
                          type="email"
                          autoComplete="email"
                          placeholder="you@example.com"
                          className={inputCls}
                        />
                      </div>
                      {(errors.email || availabilityErrors.email) && (
                        <p className="text-[11px] text-red-600 dark:text-red-400">
                          {errors.email?.message || availabilityErrors.email}
                        </p>
                      )}
                    </div>

                    {/* Telephone & WhatsApp */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="phone" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Telephone
                        </label>
                        <div className="relative">
                          <Phone className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="phone"
                            {...register("phone", {
                              onChange: (e) => {
                                const normalized = normalizeSignupPhone(e.target.value);
                                setValue("phone", normalized, { shouldValidate: true });
                                setAvailabilityErrors((prev) => ({ ...prev, phone: null }));
                              },
                              onBlur: (e) => {
                                void checkAvailability("phone", e.target.value);
                              },
                            })}
                            type="tel"
                            autoComplete="tel"
                            placeholder="0575097872"
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        {(errors.phone || availabilityErrors.phone) && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">
                            {errors.phone?.message || availabilityErrors.phone}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="whatsappNumber" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                          WhatsApp <span className="font-normal text-slate-400">(Optional)</span>
                        </label>
                        <div className="relative">
                          <MessageCircle className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="whatsappNumber"
                            {...register("whatsappNumber", {
                              onChange: (e) => {
                                const raw = e.target.value;
                                const normalized = raw.trim() ? normalizeSignupPhone(raw) : "";
                                setValue("whatsappNumber", normalized, { shouldValidate: true });
                              },
                            })}
                            type="tel"
                            placeholder="0575097872"
                            className={`${inputCls} font-mono`}
                          />
                        </div>
                        {errors.whatsappNumber && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">{errors.whatsappNumber.message}</p>
                        )}
                      </div>
                    </div>

                    {/* Referral Code (mandatory for subagent registration; locked when provided via URL) */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label htmlFor="signupCode" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {isRefLocked ? (
                            <span className="inline-flex items-center gap-1">
                              Referral code
                              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                                Locked
                              </span>
                            </span>
                          ) : (
                            <span>
                              Referral code <span className="text-red-600 dark:text-red-400">*</span>
                            </span>
                          )}
                        </label>
                        {validatingCode && <Spinner className="h-3.5 w-3.5 text-[#059669]" />}
                      </div>
                      <div className="relative">
                        <Ticket className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="signupCode"
                          {...register("signupCode")}
                          type="text"
                          required
                          readOnly={isRefLocked}
                          placeholder="e.g. AGENT-123"
                          className={`${inputCls} uppercase tracking-wider font-mono text-xs ${
                            isRefLocked
                              ? "bg-emerald-50/60 border-emerald-200 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-800/80 dark:text-emerald-200 cursor-not-allowed pr-9"
                              : ""
                          }`}
                        />
                        {isRefLocked && (
                          <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 absolute right-3 top-1/2 -translate-y-1/2" />
                        )}
                      </div>
                      {codeStatus?.checked && !isRefLocked && (
                        <p
                          className={`flex items-center gap-1.5 text-[11px] font-medium ${
                            codeStatus.valid
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400"
                          }`}
                        >
                          {codeStatus.valid ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>{codeStatus.message}</span>
                        </p>
                      )}
                      {errors.signupCode && (
                        <p className="text-[11px] text-red-600 dark:text-red-400">{errors.signupCode.message}</p>
                      )}
                    </div>

                    {/* Password & Confirm */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="password" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Password
                        </label>
                        <div className="relative">
                          <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="password"
                            {...register("password")}
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            placeholder="Min. 8 characters"
                            className={`${inputCls} pr-10`}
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
                        <p
                          className={`text-[10px] ${
                            watchedPassword.length >= 8
                              ? "text-emerald-700 dark:text-emerald-400 font-semibold"
                              : "text-slate-400"
                          }`}
                        >
                          {watchedPassword.length >= 8 ? "✓" : "•"} Minimum 8 characters
                        </p>
                        {errors.password && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">{errors.password.message}</p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label htmlFor="confirmPassword" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Confirm password
                        </label>
                        <div className="relative">
                          <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="confirmPassword"
                            {...register("confirmPassword")}
                            type={showConfirmPassword ? "text" : "password"}
                            autoComplete="new-password"
                            placeholder="Re-enter password"
                            className={`${inputCls} pr-10`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          >
                            {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                        {errors.confirmPassword && (
                          <p className="text-[11px] text-red-600 dark:text-red-400">{errors.confirmPassword.message}</p>
                        )}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting || hasAvailabilityError}
                      className="w-full h-11 rounded-xl bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] dark:text-[#042319] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm shadow-emerald-600/20 disabled:opacity-50 cursor-pointer mt-2"
                    >
                      {isSubmitting ? (
                        <>
                          <Spinner className="h-4 w-4" />
                          <span>Creating account...</span>
                        </>
                      ) : hasFee ? (
                        <>
                          <span>Register &amp; Pay GHS {signupFee.amount.toFixed(2)}</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      ) : (
                        <>
                          <span>Create Sub-Agent Account</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>

                    <p className="text-center text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                      By registering, you agree to our{" "}
                      <Link href="/terms" target="_blank" className="text-[#059669] dark:text-[#10B981] hover:underline">
                        Terms
                      </Link>
                      ,{" "}
                      <Link href="/privacy" target="_blank" className="text-[#059669] dark:text-[#10B981] hover:underline">
                        Privacy
                      </Link>
                      , and{" "}
                      <Link href="/refund-policy" target="_blank" className="text-[#059669] dark:text-[#10B981] hover:underline">
                        Refund Policy
                      </Link>
                      .
                    </p>
                  </form>
                )}
              </>
            )}

            <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500 dark:border-emerald-900/50 dark:text-slate-400">
              Already have a Sub-Agent account?{" "}
              <Link href="/agent/login" className="font-semibold text-[#059669] dark:text-[#10B981] hover:underline">
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
