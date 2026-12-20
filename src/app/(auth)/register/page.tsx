"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import {
  registerSchema,
  normalizeSignupPhone,
  type RegisterInput,
} from "@/lib/validation";
import { AuthShell, AuthFooterLink } from "@/components/auth/auth-shell";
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
} from "lucide-react";

interface SignupFeeInfo {
  enabled: boolean;
  amount: number;
  currency: string;
  description: string;
  paystackConfigured: boolean;
}

const inputCls =
  "w-full h-10 rounded-lg bg-[#F8FAFC] dark:bg-[#090B10] border border-[#E2E8F0] dark:border-[#252B3B] pl-9 pr-3 text-sm text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#475569]/60 dark:placeholder:text-[#94A3B8]/60 outline-none focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:ring-2 focus:ring-[#4F46E5]/15 dark:focus:ring-[#6366F1]/20 transition-colors";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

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

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const rawRef =
    searchParams.get("ref") ||
    searchParams.get("code") ||
    searchParams.get("aff") ||
    searchParams.get("affiliate") ||
    searchParams.get("invite") ||
    "";
  const refParam = rawRef.trim();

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
      signupCode: refParam,
      ref: refParam,
    },
  });

  useEffect(() => {
    if (refParam) {
      setValue("ref", refParam);
      setValue("signupCode", refParam);
    }
  }, [refParam, setValue]);

  const enteredCode = watch("signupCode");
  const watchedPassword = watch("password") || "";
  const watchedConfirm = watch("confirmPassword") || "";
  const watchedUsername = watch("username") || "";

  const pwChecks = {
    length: watchedPassword.length >= 8,
    upper: /[A-Z]/.test(watchedPassword),
    lower: /[a-z]/.test(watchedPassword),
    match: watchedConfirm.length > 0 && watchedPassword === watchedConfirm,
  };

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
    const error = searchParams.get("error");
    const reason = searchParams.get("reason");
    const message = searchParams.get("message");
    if (error === "payment_failed") {
      setServerError(
        reason
          ? `Payment failed: ${reason}. Please try signing up again to complete activation.`
          : "Payment was not completed. Please try again to activate your account."
      );
    } else if (error === "verification_error") {
      setServerError(message || "An error occurred while verifying your payment. Please try again.");
    } else if (error === "transaction_not_found") {
      setServerError("Registration transaction record not found. Please try submitting again.");
    }
  }, [searchParams]);

  useEffect(() => {
    const codeToValidate = enteredCode?.trim();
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
            ? data.message || "Valid referral code"
            : data.message || "Invalid or expired referral code",
        });
      } catch {
        setCodeStatus(null);
      } finally {
        setValidatingCode(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [enteredCode]);

  const onSubmit = async (data: RegisterInput) => {
    setServerError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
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

      toast("Account created. Welcome to Toppify!", "success");
      router.push("/dashboard");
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
      toast("Phone number verified! Welcome to Toppify!", "success");
      router.push("/dashboard");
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
    <AuthShell
      title={smsVerification ? "Verify your phone number" : "Create your account"}
      subtitle={
        smsVerification
          ? `Enter the 6-digit SMS code sent to ${smsVerification.phone}`
          : "Start dispatching data bundles on Toppify"
      }
    >
      {smsVerification ? (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          {serverError && (
            <div className="rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2.5 text-xs text-red-700 dark:text-red-400">
              {serverError}
            </div>
          )}

          <div className="rounded-xl border border-[#0D9488]/25 bg-[#0D9488]/10 px-3.5 py-3 text-xs text-[#0F172A] dark:text-[#F8FAFC] leading-relaxed">
            A 6-digit verification code was sent via SMS to{" "}
            <strong className="font-mono">{smsVerification.phone}</strong>. It expires in 10 minutes.
          </div>

          <div className="space-y-1.5">
            <label htmlFor="otpCode" className="block text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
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
              className="w-full h-12 rounded-lg bg-[#F8FAFC] dark:bg-[#090B10] border border-[#E2E8F0] dark:border-[#252B3B] px-3 text-center text-xl font-mono font-bold tracking-[0.4em] text-[#0F172A] dark:text-[#F8FAFC] outline-none focus:border-[#4F46E5] dark:focus:border-[#6366F1] focus:ring-2 focus:ring-[#4F46E5]/15"
            />
          </div>

          <button
            type="submit"
            disabled={verifyingOtp || otpCode.length !== 6}
            className="w-full h-10 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {verifyingOtp ? (
              <>
                <Spinner className="h-4 w-4 text-white" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <span>Verify &amp; Continue</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          <div className="flex items-center justify-center pt-1">
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={resendingOtp || resendCooldown > 0}
              className="text-xs font-semibold text-[#4F46E5] dark:text-[#6366F1] hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
            >
              {resendingOtp
                ? "Sending..."
                : resendCooldown > 0
                ? `Resend SMS in ${resendCooldown}s`
                : "Resend verification code"}
            </button>
          </div>
        </form>
      ) : (
        <>
      {redirectingPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#FFFFFF] dark:bg-[#11141D] p-6 shadow-xl border border-[#E2E8F0] dark:border-[#252B3B] text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#4F46E5]/10 dark:bg-[#6366F1]/15 text-[#4F46E5] dark:text-[#6366F1] border border-[#4F46E5]/20 dark:border-[#6366F1]/30">
              <Spinner className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Redirecting to Paystack…
              </h3>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-2 leading-relaxed">
                Complete the activation fee of{" "}
                <strong className="text-[#0F172A] dark:text-[#F8FAFC] font-semibold font-mono tabular-nums">
                  GHS {redirectingPayment.amount.toFixed(2)}
                </strong>{" "}
                to activate your account and access your dashboard.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                window.location.href = redirectingPayment.url;
              }}
              className="w-full h-10 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Proceed to Paystack</span>
              <ExternalLink className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {registrationClosed ? (
        <div className="rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-5 text-center text-xs text-amber-900 dark:text-amber-200 space-y-2">
          <AlertTriangle className="mx-auto h-6 w-6 text-amber-600 dark:text-amber-400" />
          <p className="font-semibold text-sm text-[#0F172A] dark:text-[#F8FAFC]">
            Registrations are currently closed
          </p>
          <p className="text-[#475569] dark:text-[#94A3B8]">
            New user sign-ups are temporarily paused by the administrator. Please check back later.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
          <input type="hidden" {...register("ref")} />

          {serverError && (
            <div className="rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2.5 text-xs text-red-700 dark:text-red-400">
              {serverError}
            </div>
          )}

          {refParam && (
            <div className="flex items-center justify-between rounded-lg border border-[#4F46E5]/25 dark:border-[#6366F1]/30 bg-[#4F46E5]/8 dark:bg-[#6366F1]/10 px-3 py-2 text-xs">
              <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                Referred by Partner Agent
              </span>
              <span className="font-mono font-semibold uppercase tracking-wider text-[#4F46E5] dark:text-[#818CF8] bg-[#FFFFFF] dark:bg-[#11141D] border border-[#4F46E5]/25 dark:border-[#6366F1]/30 px-2 py-0.5 rounded-md">
                {refParam}
              </span>
            </div>
          )}

          {hasFee && (
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F1F5F9] dark:bg-[#1A1F2C] p-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5 text-[#0F172A] dark:text-[#F8FAFC]">
                  <CreditCard className="h-4 w-4 text-[#4F46E5] dark:text-[#6366F1]" />
                  {signupFee.description || "Account Activation Fee"}
                </span>
                <span className="rounded-md bg-[#FFFFFF] dark:bg-[#11141D] border border-[#E2E8F0] dark:border-[#252B3B] px-2 py-0.5 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] font-mono tabular-nums">
                  GHS {signupFee.amount.toFixed(2)}
                </span>
              </div>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] leading-relaxed">
                A one-time activation fee is required. You will be redirected to Paystack after submission.
              </p>
            </div>
          )}

          {/* 1) First Name & 2) Last Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="firstName" className="block text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                First name
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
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
              <label htmlFor="lastName" className="block text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                Last name
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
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

          {/* 3) Username (auto-lowercase, no spaces, 4-15 chars, max 4 digits) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="username" className="block text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                Username
              </label>
              <span className="text-[10px] text-[#475569] dark:text-[#94A3B8] font-mono">
                {watchedUsername.length}/15 · {usernameDigitCount}/4 digits
              </span>
            </div>
            <div className="relative">
              <AtSign className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="username"
                {...register("username", {
                  onChange: (e) => {
                    const normalized = e.target.value.toLowerCase().replace(/\s+/g, "");
                    setValue("username", normalized, { shouldValidate: true });
                  },
                })}
                type="text"
                autoComplete="username"
                placeholder="e.g. kwame_99"
                maxLength={15}
                className={`${inputCls} lowercase font-mono`}
              />
            </div>
            {errors.username && (
              <p className="text-[11px] text-red-600 dark:text-red-400">{errors.username.message}</p>
            )}
          </div>

          {/* 4) Email */}
          <div className="space-y-1">
            <label htmlFor="email" className="block text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
              Email address
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="email"
                {...register("email")}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                className={inputCls}
              />
            </div>
            {errors.email && (
              <p className="text-[11px] text-red-600 dark:text-red-400">{errors.email.message}</p>
            )}
          </div>

          {/* 5) Telephone & 6) WhatsApp Number */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="phone" className="block text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                Telephone
              </label>
              <div className="relative">
                <Phone className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="phone"
                  {...register("phone", {
                    onChange: (e) => {
                      const normalized = normalizeSignupPhone(e.target.value);
                      setValue("phone", normalized, { shouldValidate: true });
                    },
                  })}
                  type="tel"
                  autoComplete="tel"
                  placeholder="0575097872"
                  className={`${inputCls} font-mono`}
                />
              </div>
              {errors.phone && (
                <p className="text-[11px] text-red-600 dark:text-red-400">{errors.phone.message}</p>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="whatsappNumber" className="block text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                WhatsApp <span className="text-[#475569] dark:text-[#94A3B8] font-normal">(Optional)</span>
              </label>
              <div className="relative">
                <MessageCircle className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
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

          {/* 7) Referral code (Optional) */}
          {signupCodeMode !== "DISABLED" && (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="signupCode" className="block text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
                  {signupCodeMode === "REQUIRED" ? (
                    <span>
                      Referral code <span className="text-red-600 dark:text-red-400">*</span>
                    </span>
                  ) : (
                    <span>
                      Referral code{" "}
                      <span className="text-[#475569] dark:text-[#94A3B8] font-normal">(Optional)</span>
                    </span>
                  )}
                </label>
                {validatingCode && <Spinner className="h-3.5 w-3.5 text-[#4F46E5] dark:text-[#6366F1]" />}
              </div>
              <div className="relative">
                <Ticket className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="signupCode"
                  {...register("signupCode")}
                  type="text"
                  placeholder="e.g. AGENT-123"
                  className={`${inputCls} uppercase tracking-wider font-mono text-xs`}
                />
              </div>
              {codeStatus?.checked && (
                <p
                  className={`flex items-center gap-1.5 text-[11px] font-medium ${
                    codeStatus.valid
                      ? "text-green-700 dark:text-green-400"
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
          )}

          {/* 8) Password */}
          <div className="space-y-1">
            <label htmlFor="password" className="block text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="password"
                {...register("password")}
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Min 8 chars, upper & lowercase"
                className={`${inputCls} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[10px]">
              <span className={pwChecks.length ? "text-teal-600 dark:text-teal-400 font-semibold" : "text-[#475569] dark:text-[#94A3B8]"}>
                {pwChecks.length ? "✓" : "•"} 8+ chars
              </span>
              <span className={pwChecks.upper ? "text-teal-600 dark:text-teal-400 font-semibold" : "text-[#475569] dark:text-[#94A3B8]"}>
                {pwChecks.upper ? "✓" : "•"} Uppercase
              </span>
              <span className={pwChecks.lower ? "text-teal-600 dark:text-teal-400 font-semibold" : "text-[#475569] dark:text-[#94A3B8]"}>
                {pwChecks.lower ? "✓" : "•"} Lowercase
              </span>
            </div>
            {errors.password && (
              <p className="text-[11px] text-red-600 dark:text-red-400">{errors.password.message}</p>
            )}
          </div>

          {/* 9) Confirm Password */}
          <div className="space-y-1">
            <label htmlFor="confirmPassword" className="block text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
              Confirm password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-[#475569] dark:text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="confirmPassword"
                {...register("confirmPassword")}
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                className={`${inputCls} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="text-[11px] text-red-600 dark:text-red-400">{errors.confirmPassword.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-10 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer mt-1"
          >
            {isSubmitting ? (
              <>
                <Spinner className="h-4 w-4 text-white" />
                <span>Creating account...</span>
              </>
            ) : hasFee ? (
              <>
                <span>Create Account &amp; Pay GHS {signupFee.amount.toFixed(2)}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            ) : (
              <>
                <span>Create Account</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          <p className="text-center text-[11px] text-[#475569] dark:text-[#94A3B8] leading-relaxed pt-1">
            By registering, you agree to our{" "}
            <Link
              href="/terms"
              target="_blank"
              className="text-[#4F46E5] dark:text-[#6366F1] hover:underline underline-offset-4"
            >
              Terms
            </Link>
            ,{" "}
            <Link
              href="/privacy"
              target="_blank"
              className="text-[#4F46E5] dark:text-[#6366F1] hover:underline underline-offset-4"
            >
              Privacy
            </Link>
            , and{" "}
            <Link
              href="/refund-policy"
              target="_blank"
              className="text-[#4F46E5] dark:text-[#6366F1] hover:underline underline-offset-4"
            >
              Refunds
            </Link>
            .
          </p>
        </form>
      )}
        </>
      )}

      <AuthFooterLink
        href="/login"
        prompt="Already have an account?"
        cta="Sign in"
      />
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#090B10] flex justify-center items-center">
          <Spinner className="h-7 w-7 text-[#4F46E5] dark:text-[#6366F1]" />
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
