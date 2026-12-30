"use client";

import * as React from "react";
import Link from "next/link";
import { PageHeader, Spinner } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { WithdrawalBypassCard } from "@/components/admin/withdrawal-bypass-card";
import { useToast } from "@/components/toast";
import { ArkeselSettingsCard } from "@/components/admin/arkesel-settings-card";
import {
  Globe,
  Layers,
  Save,
  ShieldCheck,
  Store,
  Users,
  Wallet,
  Wrench,
  Lock,
  MessageSquare,
  FileText,
  Mail,
  Eye,
  EyeOff,
  Send,
  Megaphone,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Check,
  Server,
  Clock,
} from "lucide-react";
import { ProviderApisSettings } from "@/components/admin/provider-apis-settings";
import { NetworkSwitchesCard } from "@/components/admin/network-switches-card";
import { DEFAULT_NETWORK_VALIDITY } from "@/lib/types";
import {
  DEFAULT_SCHEDULED_OFFLINE_END,
  DEFAULT_SCHEDULED_OFFLINE_START,
  formatTime12h,
  isWithinScheduledOfflineWindow,
} from "@/lib/scheduled-offline";

type Category =
  | "orders"
  | "provider_apis"
  | "users"
  | "announcements"
  | "mtn"
  | "storefront"
  | "billing"
  | "email"
  | "api"
  | "general"
  | "momo"
  | "wallet"
  | "maintenance"
  | "security"
  | "notifications"
  | "reports";

const CATEGORIES: Array<{ id: Category; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "orders", label: "Orders & Submission", icon: Layers },
  { id: "provider_apis", label: "Order Processing APIs", icon: Server },
  { id: "users", label: "Users & Roles", icon: Users },
  { id: "announcements", label: "Announcement Banner", icon: Megaphone },
  { id: "mtn", label: "MTN Verification", icon: ShieldCheck },
  { id: "storefront", label: "Storefront & Markup", icon: Store },
  { id: "billing", label: "Billing & Payments", icon: Globe },
  { id: "email", label: "Email & Brevo", icon: Mail },
  { id: "api", label: "API Access", icon: Layers },
  { id: "general", label: "General & Branding", icon: Globe },
  { id: "momo", label: "Send Claim / MoMo", icon: Wallet },
  { id: "wallet", label: "Wallet & Withdrawals", icon: Wallet },
  { id: "maintenance", label: "Maintenance", icon: Wrench },
  { id: "security", label: "Security", icon: Lock },
  { id: "notifications", label: "Notifications & Contact", icon: MessageSquare },
  { id: "reports", label: "Reports", icon: FileText },
];

export default function AdminSettingsPage() {
  const { toast } = useToast();
  const [settings, setSettings] = React.useState<Record<string, string>>({});
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [activeCat, setActiveCat] = React.useState<Category>("orders");
  const [showPaystackKey, setShowPaystackKey] = React.useState(false);
  const [showMoolrePubKey, setShowMoolrePubKey] = React.useState(false);
  const [showMoolrePrivKey, setShowMoolrePrivKey] = React.useState(false);
  const [showMoolreWebhookSecret, setShowMoolreWebhookSecret] = React.useState(false);
  const [siteOrigin, setSiteOrigin] = React.useState("https://topit9.com");
  const [showBrevoKey, setShowBrevoKey] = React.useState(false);

  React.useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setSiteOrigin(window.location.origin);
    }
  }, []);
  const [testEmailTo, setTestEmailTo] = React.useState("");
  const [sendingTestEmail, setSendingTestEmail] = React.useState(false);
  const [newTemplateText, setNewTemplateText] = React.useState("");
  const [newCategoryText, setNewCategoryText] = React.useState("");

  const DEFAULT_ANNOUNCEMENT_TEMPLATES = React.useMemo(
    () => [
      "⚠️ MTN network downtime currently affecting orders. Processing will resume shortly.",
      "🛠️ Scheduled maintenance tonight at 11:00 PM GMT. Service will be briefly unavailable.",
      "🎉 Promo Alert! Enjoy special reseller data bundle rates this weekend.",
      "⏳ Telecel bundle deliveries are experiencing slight delays. We are actively monitoring.",
      "✅ System updates completed. All services are running at normal capacity.",
    ],
    []
  );

  const ADMIN_PAGE_OPTIONS = React.useMemo(
    () => [
      { href: "/admin", label: "Dashboard Overview" },
      { href: "/admin/orders", label: "Orders" },
      { href: "/admin/order-api-logs", label: "Order API Logs" },
      { href: "/admin/exports", label: "Exports" },
      { href: "/admin/delivery-reports", label: "Not Received (Reports)" },
      { href: "/admin/mtn-verification", label: "MTN Verification" },
      { href: "/admin/storefronts", label: "Storefronts" },
      { href: "/admin/packages", label: "Package Catalogue" },
      { href: "/admin/pricing", label: "Pricing Matrix" },
      { href: "/admin/billing", label: "Billing & Payments" },
      { href: "/admin/reports", label: "Reports & Analytics" },
      { href: "/admin/users", label: "Users & Accounts" },
      { href: "/admin/users/signup-codes", label: "Signup Codes" },
      { href: "/admin/api", label: "Developer API" },
      { href: "/admin/settings", label: "Platform Settings" },
      { href: "/admin/audit-logs", label: "Audit Logs" },
    ],
    []
  );

  const SYSTEM_DEFAULT_CATEGORIES = React.useMemo(
    () => ["MTN", "TELECEL", "AIRTELTIGO", "AIRTELTIGO_BIGTIME"],
    []
  );

  const customAnnouncementTemplates: string[] = React.useMemo(() => {
    try {
      return settings.announcement_templates ? JSON.parse(settings.announcement_templates) : [];
    } catch {
      return [];
    }
  }, [settings.announcement_templates]);

  const secretaryAllowedPages: string[] = React.useMemo(() => {
    try {
      return settings.secretary_allowed_pages
        ? JSON.parse(settings.secretary_allowed_pages)
        : ["/admin", "/admin/orders", "/admin/exports", "/admin/delivery-reports"];
    } catch {
      return ["/admin", "/admin/orders", "/admin/exports", "/admin/delivery-reports"];
    }
  }, [settings.secretary_allowed_pages]);

  const customCategories: string[] = React.useMemo(() => {
    try {
      return settings.custom_package_categories
        ? JSON.parse(settings.custom_package_categories)
        : [];
    } catch {
      return [];
    }
  }, [settings.custom_package_categories]);

  const validityLabels: Record<string, string> = React.useMemo(() => {
    try {
      const parsed = settings.network_validity_labels
        ? JSON.parse(settings.network_validity_labels)
        : {};
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, string>)
        : {};
    } catch {
      return {};
    }
  }, [settings.network_validity_labels]);

  const validityCategories: string[] = React.useMemo(() => {
    return Array.from(
      new Set([
        "MTN",
        "MTN OBOLO",
        "TELECEL",
        "AIRTELTIGO",
        "AIRTELTIGO_BIGTIME",
        ...customCategories,
        ...Object.keys(validityLabels),
      ])
    );
  }, [customCategories, validityLabels]);

  React.useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d) => setSettings(d.settings ?? {}))
      .finally(() => setLoading(false));
  }, []);

  const [justSaved, setJustSaved] = React.useState(false);

  const save = async () => {
    setSaving(true);
    setJustSaved(false);
    try {
      toast("Saving settings…", "info");
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const json = await res.json();
      if (!res.ok) return toast(json.error ?? "Save failed", "error");
      setSettings(json.settings ?? {});
      setJustSaved(true);
      toast("✅ Settings saved!", "success");
      setTimeout(() => setJustSaved(false), 2200);
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestEmail = async () => {
    setSendingTestEmail(true);
    try {
      const res = await fetch("/api/admin/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toEmail: testEmailTo.trim() || undefined,
          apiKey: settings.brevo_api_key?.trim() || undefined,
          senderEmail: settings.brevo_sender_email?.trim() || undefined,
          senderName: settings.brevo_sender_name?.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to send test email", "error");
        return;
      }
      toast(`Test email sent successfully to ${json.recipient}!`, "success");
    } catch {
      toast("Failed to trigger test email", "error");
    } finally {
      setSendingTestEmail(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="h-6 w-6 text-brand-600" />
      </div>
    );
  }

  const isHalted = settings.order_processing_halted === "true";
  const scheduledOfflineEnabled = settings.scheduled_offline_enabled === "true";
  const scheduledOfflineStart = settings.scheduled_offline_start || DEFAULT_SCHEDULED_OFFLINE_START;
  const scheduledOfflineEnd = settings.scheduled_offline_end || DEFAULT_SCHEDULED_OFFLINE_END;
  const scheduledOfflineActiveNow =
    scheduledOfflineEnabled && isWithinScheduledOfflineWindow(scheduledOfflineStart, scheduledOfflineEnd);
  const nowUtc = new Date();
  const currentGmtLabel = `${String(nowUtc.getUTCHours()).padStart(2, "0")}:${String(nowUtc.getUTCMinutes()).padStart(2, "0")} GMT+0`;
  const submissionKillSwitchOn = settings.number_submission_page_enabled !== "false";
  const liveDeliverySpeedOn = settings.live_delivery_speed_enabled !== "false";
  const mtnSingleOrderDaily = settings.mtn_single_order_per_day_enabled === "true";
  const allowRegistration = settings.allow_user_registration !== "false";
  const mtnVerificationEnabled = settings.mtn_number_verification_enabled === "true";
  const storefrontEnabled = settings.storefront_feature_enabled !== "false";
  const storefrontApplyEnabled = settings.storefront_apply_enabled !== "false";
  const activePaymentGateway = settings.active_payment_gateway === "moolre" ? "moolre" : "paystack";
  const paystackMasterEnabled = settings.paystack_enabled !== "false";
  const paystackTopupEnabled = settings.paystack_topup_enabled === "true";
  const paystackOrdersEnabled = settings.paystack_orders_enabled !== "false";
  const paystackAfaEnabled = settings.paystack_afa_enabled !== "false";
  const paystackStorefrontEnabled = settings.paystack_storefront_enabled !== "false";
  const paystackWebhookUrl = `${siteOrigin}/api/billing/paystack/webhook`;
  const paystackCallbackUrl = `${siteOrigin}/api/billing/paystack/callback`;
  const paystackStorefrontCallbackUrl = `${siteOrigin}/api/store/paystack/callback`;
  const moolreWebhookUrl = `${siteOrigin}/api/webhooks/moolre`;
  const loginOtpEnabled = settings.login_otp_enabled === "true";
  const apiFeatureEnabled = settings.api_feature_enabled === "true";
  const defaultRole = settings.default_register_role || "USER";
  const signupFeeEnabled = settings.signup_fee_enabled === "true";
  const signupFeeAmount = settings.signup_fee_amount || "";
  const signupFeeDesc = settings.signup_fee_description || "Account Activation Fee";
  const hasPaystackConfigured = !!(settings.paystack_secret_key?.trim());

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Settings"
        description="Configure system operations, ordering rules, registration, and storefronts"
        actions={
          <Button
            onClick={save}
            disabled={saving}
            className={`gap-1.5 ${justSaved ? "bg-emerald-600 hover:bg-emerald-600 text-white" : ""}`}
          >
            {saving ? (
              <>
                <Spinner className="h-4 w-4" />
                <span>Saving…</span>
              </>
            ) : justSaved ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                <span>Saved!</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                <span>Save Changes</span>
              </>
            )}
          </Button>
        }
      />

      {/* Categories Bar */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = activeCat === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setActiveCat(cat.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                active
                  ? "bg-brand-600 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-white/20"
              }`}
            >
              <Icon className="h-4 w-4" />
              {cat.label}
            </button>
          );
        })}
      </div>

      <div className="max-w-3xl space-y-5">
        {/* Category 1: Orders & Submission */}
        {activeCat === "orders" && (
          <div className="space-y-4">
            <NetworkSwitchesCard />

            {/* Number submission kill switch */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Number Submission Page Kill Switch
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Turn on or off the Send Orders submission page (`/dashboard/send`). When turned off,
                    customers cannot submit new recipient numbers.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={submissionKillSwitchOn}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      number_submission_page_enabled: submissionKillSwitchOn ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    submissionKillSwitchOn ? "bg-emerald-600" : "bg-red-500"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      submissionKillSwitchOn ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
              <p
                className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${
                  submissionKillSwitchOn
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                    : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"
                }`}
              >
                {submissionKillSwitchOn
                  ? "✓ Number submission page is ACTIVE (users can submit orders)"
                  : "✕ Number submission page is KILLED/OFF (submission disabled)"}
              </p>
            </div>

            {/* Live Delivery Speed & Estimated Wait Tracker */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Live Delivery Speed & Estimated Wait Tracker
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Toggle display of the live delivery turnaround speed card and recent delivered orders showcase on the Send Orders page (`/dashboard/send`).
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={liveDeliverySpeedOn}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      live_delivery_speed_enabled: liveDeliverySpeedOn ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    liveDeliverySpeedOn ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      liveDeliverySpeedOn ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
              <p
                className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${
                  liveDeliverySpeedOn
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                }`}
              >
                {liveDeliverySpeedOn
                  ? "✓ Live delivery speed tracker is ACTIVE on Send Orders page"
                  : "✕ Live delivery speed tracker is HIDDEN / OFF"}
              </p>
            </div>

            {/* MTN single order per day */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    MTN Number Single Order Per Day
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    When enabled, an MTN phone number can only receive a single bundle order per day.
                    Subsequent orders to the same MTN number on the same day are rejected.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={mtnSingleOrderDaily}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      mtn_single_order_per_day_enabled: mtnSingleOrderDaily ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    mtnSingleOrderDaily ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      mtnSingleOrderDaily ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
              <p
                className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${
                  mtnSingleOrderDaily
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {mtnSingleOrderDaily
                  ? "✓ Enabled: Strictly 1 order per MTN number each day"
                  : "○ Disabled: MTN numbers can receive multiple orders per day"}
              </p>
            </div>

            {/* Global order processing halted switch */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Global Order Processing Switch
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Emergency system pause. When halted, all order endpoints return a 503 service unavailable message.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isHalted}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      order_processing_halted: isHalted ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    isHalted ? "bg-red-500" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      isHalted ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
              <p
                className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${
                  isHalted
                    ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"
                    : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                }`}
              >
                {isHalted ? "⚠ Order processing is currently HALTED" : "✓ Order processing is running normally"}
              </p>
            </div>

            {/* Scheduled Off-Hours Auto-Switch (GMT+0 London Time) */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Scheduled Off-Hours Auto-Switch (GMT+0 London Time)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Automatically switch off all data packages during off-hours (e.g. 6:00 PM – 6:00 AM GMT+0) so no orders can be placed on the website until the site comes back online.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={scheduledOfflineEnabled}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      scheduled_offline_enabled: scheduledOfflineEnabled ? "false" : "true",
                      scheduled_offline_start: s.scheduled_offline_start || DEFAULT_SCHEDULED_OFFLINE_START,
                      scheduled_offline_end: s.scheduled_offline_end || DEFAULT_SCHEDULED_OFFLINE_END,
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    scheduledOfflineEnabled ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      scheduledOfflineEnabled ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Switch Off At (GMT+0)</Label>
                  <Input
                    type="time"
                    value={scheduledOfflineStart}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        scheduled_offline_start: e.target.value,
                      }))
                    }
                    className="font-mono"
                  />
                  <p className="text-[11px] text-slate-400">
                    Packages turn off at {formatTime12h(scheduledOfflineStart)} GMT+0
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label>Come Back Online At (GMT+0)</Label>
                  <Input
                    type="time"
                    value={scheduledOfflineEnd}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        scheduled_offline_end: e.target.value,
                      }))
                    }
                    className="font-mono"
                  />
                  <p className="text-[11px] text-slate-400">
                    Ordering resumes at {formatTime12h(scheduledOfflineEnd)} GMT+0
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Current London Time: {currentGmtLabel}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      scheduled_offline_start: DEFAULT_SCHEDULED_OFFLINE_START,
                      scheduled_offline_end: DEFAULT_SCHEDULED_OFFLINE_END,
                    }))
                  }
                  className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  Reset to 6:00 PM – 6:00 AM GMT+0
                </button>
              </div>

              <p
                className={`rounded-xl px-3 py-2 text-xs font-medium ${
                  !scheduledOfflineEnabled
                    ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    : scheduledOfflineActiveNow
                    ? "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
                    : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                }`}
              >
                {!scheduledOfflineEnabled
                  ? "○ Scheduled off-hours switch is OFF (24/7 ordering enabled)"
                  : scheduledOfflineActiveNow
                  ? `⏳ Currently OFFLINE: Packages are switched off (${formatTime12h(scheduledOfflineStart)} – ${formatTime12h(scheduledOfflineEnd)} GMT+0)`
                  : `✓ Schedule ACTIVE: Packages will switch off at ${formatTime12h(scheduledOfflineStart)} and resume at ${formatTime12h(scheduledOfflineEnd)} GMT+0`}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Batch Submission Limits
              </h3>
              <div className="space-y-1.5">
                <Label>Max orders per batch upload/paste</Label>
                <Input
                  type="number"
                  value={settings.max_orders_per_submission ?? "500"}
                  onChange={(e) => setSettings((s) => ({ ...s, max_orders_per_submission: e.target.value }))}
                  placeholder="500"
                />
                <p className="text-[11px] text-slate-400">
                  Caps the maximum number of lines processed in a single Send Order batch.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Dashboard &amp; Orders Auto-Refresh
              </h3>
              <div className="space-y-1.5">
                <Label>Auto-refresh interval (seconds)</Label>
                <Input
                  type="number"
                  min="0"
                  value={settings.admin_dashboard_refresh_interval ?? "30"}
                  onChange={(e) => setSettings((s) => ({ ...s, admin_dashboard_refresh_interval: e.target.value }))}
                  placeholder="30"
                />
                <p className="text-[11px] text-slate-400">
                  Controls how frequently the admin dashboard, orders list, and delivery reports automatically refresh to pull new orders and updates (default: 30 seconds). Set to 0 to disable auto-refresh.
                </p>
              </div>
            </div>

            {/* Package & Order Categories (Custom Categories) */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Package &amp; Order Categories
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Manage network bundle categories beyond the default 4 (MTN, Telecel, AirtelTigo, AirtelTigo Big Time).
                  Custom categories appear in the package manager, pricing matrix, and ordering filters.
                </p>
              </div>

              <div className="space-y-2">
                <Label>Active Categories</Label>
                <div className="flex flex-wrap gap-2">
                  {SYSTEM_DEFAULT_CATEGORIES.map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      {cat}
                      <span className="text-[10px] text-slate-400 font-normal">(System)</span>
                    </span>
                  ))}
                  {customCategories.map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-1.5 text-xs font-semibold text-brand-800 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                      {cat}
                      <button
                        type="button"
                        onClick={() => {
                          const next = customCategories.filter((c) => c !== cat);
                          setSettings((s) => ({ ...s, custom_package_categories: JSON.stringify(next) }));
                          toast(`Category "${cat}" removed`, "info");
                        }}
                        className="ml-1 rounded-full p-0.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                        title="Remove category"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <Label>Add Custom Category</Label>
                <div className="mt-1.5 flex gap-2">
                  <Input
                    value={newCategoryText}
                    onChange={(e) => setNewCategoryText(e.target.value.toUpperCase())}
                    placeholder="e.g. SURFLINE or SPECTRANET"
                    className="uppercase font-mono text-xs max-w-sm"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const trimmed = newCategoryText.trim().toUpperCase();
                      if (!trimmed) return;
                      if (SYSTEM_DEFAULT_CATEGORIES.includes(trimmed) || customCategories.includes(trimmed)) {
                        toast("Category already exists", "error");
                        return;
                      }
                      const next = [...customCategories, trimmed];
                      setSettings((s) => ({ ...s, custom_package_categories: JSON.stringify(next) }));
                      setNewCategoryText("");
                      toast(`Category "${trimmed}" added`, "success");
                    }}
                    className="gap-1"
                  >
                    <Plus className="h-4 w-4" /> Add Category
                  </Button>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Storefront Validity Labels
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure the validity badge text shown on storefront bundle cards and checkout dialogs for each network category (e.g. &quot;90 days&quot;, &quot;60 days&quot;, &quot;Non-Expiry&quot;).
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {validityCategories.map((cat) => {
                  const value =
                    validityLabels[cat] ??
                    DEFAULT_NETWORK_VALIDITY[cat] ??
                    "Non-Expiry";
                  return (
                    <div key={cat} className="space-y-1">
                      <Label className="text-xs font-semibold">{cat}</Label>
                      <Input
                        value={value}
                        onChange={(e) => {
                          const next = {
                            ...DEFAULT_NETWORK_VALIDITY,
                            ...validityLabels,
                            [cat]: e.target.value,
                          };
                          setSettings((s) => ({
                            ...s,
                            network_validity_labels: JSON.stringify(next),
                          }));
                        }}
                        placeholder="e.g. Non-Expiry or 60 days"
                        className="text-xs"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Category 2: Users & Roles */}
        {activeCat === "users" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Registration & Default Role
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Choose the default role assigned to new customers upon account creation.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label>Default role customer gets when they first register</Label>
                <select
                  value={defaultRole}
                  onChange={(e) => setSettings((s) => ({ ...s, default_register_role: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white [&>option]:bg-white dark:[&>option]:bg-slate-900"
                >
                  <option value="USER">USER (Regular data customer)</option>
                  <option value="AGENT">AGENT (Agent account with Storefront + API)</option>
                  <option value="RESELLER">RESELLER (Wholesale / Reseller account)</option>
                </select>
                <p className="text-[11px] text-slate-400">
                  New registrations will automatically receive this system role.
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Allow New Registrations
                  </h4>
                  <p className="text-xs text-slate-500">
                    When disabled, the register page blocks new account submissions.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowRegistration}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      allow_user_registration: allowRegistration ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    allowRegistration ? "bg-emerald-600" : "bg-red-500"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      allowRegistration ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Signup Monetization & Registration Fee */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Signup Monetization &amp; Registration Fee
                    </h3>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        signupFeeEnabled
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {signupFeeEnabled ? "ACTIVE" : "DISABLED"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Require new users to pay an activation fee via Paystack before their account is activated and granted dashboard access.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={signupFeeEnabled}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      signup_fee_enabled: signupFeeEnabled ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    signupFeeEnabled ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      signupFeeEnabled ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>

              {signupFeeEnabled && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-4">
                  {!hasPaystackConfigured && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                      <div>
                        <p className="font-semibold">Paystack Secret Key is missing or not saved</p>
                        <p className="mt-0.5">
                          Make sure to configure your Paystack Secret Key under the Billing &amp; Payments tab (or in .env) so customers can be redirected to pay.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="signup_fee_amount">Registration Fee Amount (GHS)</Label>
                      <Input
                        id="signup_fee_amount"
                        type="number"
                        step="0.5"
                        min="0"
                        placeholder="e.g. 50.00"
                        value={signupFeeAmount}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, signup_fee_amount: e.target.value }))
                        }
                      />
                      <p className="text-[11px] text-slate-400">
                        Amount in Ghana Cedis (GHS) charged at registration.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="signup_fee_description">Fee Label / Purpose</Label>
                      <Input
                        id="signup_fee_description"
                        type="text"
                        placeholder="e.g. Account Activation Fee"
                        value={signupFeeDesc}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, signup_fee_description: e.target.value }))
                        }
                      />
                      <p className="text-[11px] text-slate-400">
                        Shown to the customer on the signup page and Paystack checkout summary.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                    <p className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      Activation Flow Summary
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      1. User completes the registration form and clicks Sign Up.<br />
                      2. User is prompted and redirected to Paystack hosted checkout.<br />
                      3. Once payment of GHS {signupFeeAmount || "0.00"} is confirmed, account status becomes ACTIVE and user is redirected to the dashboard.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Secretary Role & Permissions */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Secretary Role &amp; Permissions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure access control and authentication behavior for staff members assigned the SECRETARY role.
                </p>
              </div>

              {/* Secretary OTP Bypass */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Secretary Login Without OTP
                  </h4>
                  <p className="text-xs text-slate-500">
                    When enabled, accounts with the SECRETARY role bypass email OTP verification on login for faster operational access.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.secretary_login_without_otp === "true"}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      secretary_login_without_otp: s.secretary_login_without_otp === "true" ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    settings.secretary_login_without_otp === "true" ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      settings.secretary_login_without_otp === "true" ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>

              {/* Secretary Allowed Pages Checklist */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Secretary Page Access Permissions
                    </h4>
                    <p className="text-xs text-slate-500">
                      Select which admin dashboard sections Secretaries are permitted to view and manage.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          secretary_allowed_pages: JSON.stringify(ADMIN_PAGE_OPTIONS.map((o) => o.href)),
                        }))
                      }
                      className="text-[11px] font-semibold text-brand-600 hover:underline dark:text-brand-400"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300 dark:text-slate-700">|</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          secretary_allowed_pages: JSON.stringify(["/admin"]),
                        }))
                      }
                      className="text-[11px] font-semibold text-slate-500 hover:underline dark:text-slate-400"
                    >
                      Reset to Minimal
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1">
                  {ADMIN_PAGE_OPTIONS.map((page) => {
                    const isChecked = secretaryAllowedPages.includes(page.href);
                    return (
                      <label
                        key={page.href}
                        className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-xs transition-colors cursor-pointer ${
                          isChecked
                            ? "border-brand-500/40 bg-brand-50/40 text-slate-900 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-white"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            const next = isChecked
                              ? secretaryAllowedPages.filter((p) => p !== page.href)
                              : [...secretaryAllowedPages, page.href];
                            setSettings((s) => ({ ...s, secretary_allowed_pages: JSON.stringify(next) }));
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold truncate">{page.label}</p>
                          <p className="text-[10px] text-slate-400 font-mono">{page.href}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Category: Announcement Banner */}
        {activeCat === "announcements" && (
          <div className="space-y-4">
            {/* Pop-up Announcement Modal (View-Once / Max-Views) */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    Pop-up Announcement Modal (View-Once / Max-Views)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Show an announcement pop-up dialog on user dashboards with a configurable max-views limit (set Max Views to 1 for view-once).
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.popup_announcement_enabled === "true"}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      popup_announcement_enabled: s.popup_announcement_enabled === "true" ? "false" : "true",
                      popup_announcement_id: s.popup_announcement_id || String(Date.now()),
                      popup_announcement_updated_at: new Date().toISOString(),
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    settings.popup_announcement_enabled === "true" ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      settings.popup_announcement_enabled === "true" ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Pop-up Title</Label>
                  <Input
                    value={settings.popup_announcement_title ?? ""}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, popup_announcement_title: e.target.value }))
                    }
                    placeholder="Delivery update"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Max Views (1 = View Once)</Label>
                  <Input
                    type="number"
                    min="1"
                    max="99"
                    value={settings.popup_announcement_max_views ?? "1"}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, popup_announcement_max_views: e.target.value }))
                    }
                    placeholder="1"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Pop-up Message</Label>
                <Textarea
                  rows={3}
                  value={settings.popup_announcement_message ?? ""}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, popup_announcement_message: e.target.value }))
                  }
                  placeholder="Delivery is currently on fire! Keep your orders coming."
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Click &quot;Publish as New&quot; when editing so users who dismissed an older message see the new one.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSettings((s) => ({
                      ...s,
                      popup_announcement_id: String(Date.now()),
                      popup_announcement_updated_at: new Date().toISOString(),
                    }));
                    toast("Pop-up version bumped — click Save Settings to publish to all users", "success");
                  }}
                  className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  Publish as New (Reset User Views)
                </button>
              </div>
            </div>

            {/* Live Preview Card */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Megaphone className="h-4 w-4 text-brand-600" />
                    Global Announcement Banner
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Displays continuously across the top of all user dashboard pages with right-to-left continuous slide-and-fade animation.
                  </p>
                </div>
                {settings.site_announcement?.trim() ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Active
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    Inactive (Empty)
                  </span>
                )}
              </div>

              {/* Active Text Input */}
              <div className="space-y-1.5 pt-2">
                <div className="flex items-center justify-between">
                  <Label>Current Active Announcement</Label>
                  {settings.site_announcement && (
                    <button
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, site_announcement: "" }))}
                      className="text-[11px] font-medium text-red-500 hover:underline"
                    >
                      Clear Banner
                    </button>
                  )}
                </div>
                <Textarea
                  rows={2}
                  value={settings.site_announcement ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, site_announcement: e.target.value }))}
                  placeholder="Enter global announcement text (or choose from pre-typed templates below)..."
                />
              </div>

              {/* Live Animated Preview */}
              <div className="pt-2">
                <Label className="text-xs text-slate-400 uppercase tracking-wider">Live User Preview</Label>
                <div className="mt-1.5 overflow-hidden rounded-xl border border-amber-300/60 bg-amber-400/15 py-2.5 px-3 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200 shadow-inner">
                  {settings.site_announcement?.trim() ? (
                    <div className="overflow-hidden whitespace-nowrap">
                      <p className="inline-block text-xs font-semibold animate-banner-slide">
                        📢 {settings.site_announcement} &nbsp;&nbsp;&nbsp; • &nbsp;&nbsp;&nbsp; 📢 {settings.site_announcement}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-center italic text-slate-400 py-1">
                      No announcement active. Enter text above or click "Use Template" below to preview.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Pre-typed Templates Management */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-500" /> Pre-typed Announcement Templates
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Select a pre-typed message for instant activation, or save your own custom announcements for reuse.
                </p>
              </div>

              {/* Add Custom Template */}
              <div className="flex gap-2">
                <Input
                  value={newTemplateText}
                  onChange={(e) => setNewTemplateText(e.target.value)}
                  placeholder="Create a new reusable announcement template..."
                  className="text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const trimmed = newTemplateText.trim();
                    if (!trimmed) return;
                    const next = [...customAnnouncementTemplates, trimmed];
                    setSettings((s) => ({ ...s, announcement_templates: JSON.stringify(next) }));
                    setNewTemplateText("");
                    toast("New template saved", "success");
                  }}
                  className="gap-1 shrink-0"
                >
                  <Plus className="h-4 w-4" /> Save Template
                </Button>
              </div>

              {/* Templates List */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Ready-to-Use Templates
                </p>
                <div className="space-y-2">
                  {DEFAULT_ANNOUNCEMENT_TEMPLATES.map((tmpl, idx) => {
                    const isCurrent = settings.site_announcement === tmpl;
                    return (
                      <div
                        key={`default-${idx}`}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-xs transition-colors ${
                          isCurrent
                            ? "border-emerald-500/40 bg-emerald-50/40 dark:border-emerald-500/30 dark:bg-emerald-500/10"
                            : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            Preset
                          </span>
                          <p className="truncate font-medium text-slate-800 dark:text-slate-200">{tmpl}</p>
                        </div>
                        <div className="shrink-0 flex items-center gap-2">
                          {isCurrent ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                              <Check className="h-3.5 w-3.5" /> Active
                            </span>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSettings((s) => ({ ...s, site_announcement: tmpl }));
                                toast("Applied template to active announcement", "info");
                              }}
                              className="h-7 text-xs"
                            >
                              Use Template
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {customAnnouncementTemplates.map((tmpl, idx) => {
                    const isCurrent = settings.site_announcement === tmpl;
                    return (
                      <div
                        key={`custom-${idx}`}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-xs transition-colors ${
                          isCurrent
                            ? "border-emerald-500/40 bg-emerald-50/40 dark:border-emerald-500/30 dark:bg-emerald-500/10"
                            : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
                            Custom
                          </span>
                          <p className="truncate font-medium text-slate-800 dark:text-slate-200">{tmpl}</p>
                        </div>
                        <div className="shrink-0 flex items-center gap-2">
                          {isCurrent ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                              <Check className="h-3.5 w-3.5" /> Active
                            </span>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSettings((s) => ({ ...s, site_announcement: tmpl }));
                                toast("Applied template to active announcement", "info");
                              }}
                              className="h-7 text-xs"
                            >
                              Use Template
                            </Button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const next = customAnnouncementTemplates.filter((_, i) => i !== idx);
                              setSettings((s) => ({ ...s, announcement_templates: JSON.stringify(next) }));
                              toast("Template removed", "info");
                            }}
                            className="rounded p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                            title="Delete template"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Category 3: MTN Number Verification */}
        {activeCat === "mtn" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    MTN Number Verification Enforcement
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {mtnVerificationEnabled
                      ? "Enforced: Only whitelisted MTN numbers can purchase MTN data bundles."
                      : "Relaxed: Any valid MTN number can order; unverified numbers are logged for admin review."}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={mtnVerificationEnabled}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      mtn_number_verification_enabled: mtnVerificationEnabled ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    mtnVerificationEnabled ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      mtnVerificationEnabled ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-1.5 pt-2">
                <Label>User Verification Instructions</Label>
                <Textarea
                  rows={3}
                  value={settings.mtn_verification_instructions ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, mtn_verification_instructions: e.target.value }))}
                  placeholder="Submit your MTN number for verification before purchasing MTN packages."
                  className="text-xs"
                />
              </div>

              <div className="flex items-center gap-3 pt-2 text-xs border-t border-slate-100 dark:border-slate-800">
                <Link href="/admin/mtn-verification?tab=accepted" className="text-brand-600 hover:underline dark:text-brand-400 font-medium">
                  Manage Accepted Numbers →
                </Link>
                <Link href="/admin/mtn-verification?tab=batches" className="text-brand-600 hover:underline dark:text-brand-400 font-medium">
                  Verification Batches →
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Category 4: Storefront & Markup */}
        {activeCat === "storefront" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Bulk Storefront Feature Switch (Master Toggle)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Admin master switch to bulk disable/pause or re-enable all customer reseller storefronts.
                    When paused, all public storefront pages and store checkouts are immediately blocked.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={storefrontEnabled}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      storefront_feature_enabled: storefrontEnabled ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    storefrontEnabled ? "bg-emerald-600" : "bg-red-500"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      storefrontEnabled ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>

              <div
                className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium flex items-center justify-between ${
                  storefrontEnabled
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                    : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"
                }`}
              >
                <span>
                  {storefrontEnabled
                    ? "✓ All storefronts are ACTIVE — Resellers can take orders and customers can purchase."
                    : "⚠ All storefronts are BULK DISABLED / PAUSED — Public store visitors see maintenance notice."}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      storefront_feature_enabled: storefrontEnabled ? "false" : "true",
                    }))
                  }
                  className="font-bold underline ml-2 shrink-0"
                >
                  {storefrontEnabled ? "Pause All Now" : "Re-Enable All"}
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Storefront Apply Access
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    When enabled, users can submit new storefront applications.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={storefrontApplyEnabled}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      storefront_apply_enabled: storefrontApplyEnabled ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    storefrontApplyEnabled ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      storefrontApplyEnabled ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <Link href="/admin/storefronts" className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400">
                  Manage Storefront Applications &amp; Withdrawals →
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Category 5: General & Branding */}
        {activeCat === "general" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Branding & Support Contacts
              </h3>
              <div className="space-y-1.5">
                <Label>Platform / Site Name</Label>
                <Input
                  value={settings.site_name ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, site_name: e.target.value }))}
                  placeholder="Toppify"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Global User Announcement Banner</Label>
                <Input
                  value={settings.site_announcement ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, site_announcement: e.target.value }))}
                  placeholder="e.g. Scheduled maintenance tonight at 11 PM GMT."
                />
                <p className="text-[11px] text-slate-400">
                  Displays as an announcement strip across the user dashboard when set.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <Label>Support WhatsApp Number</Label>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.support_whatsapp_chat_enabled !== "false"}
                    onClick={() =>
                      setSettings((s) => ({
                        ...s,
                        support_whatsapp_chat_enabled:
                          s.support_whatsapp_chat_enabled === "false" ? "true" : "false",
                      }))
                    }
                    className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                      settings.support_whatsapp_chat_enabled !== "false"
                        ? "bg-emerald-600"
                        : "bg-slate-300 dark:bg-slate-700"
                    }`}
                    title="Show/hide Chat us on WhatsApp in the chat bubble"
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                        settings.support_whatsapp_chat_enabled !== "false" ? "left-[18px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>
                <Input
                  value={settings.support_whatsapp ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, support_whatsapp: e.target.value }))}
                  placeholder="233XXXXXXXXX"
                />
                <p className="text-[11px] text-slate-400">
                  Used for the &ldquo;Chat us on WhatsApp&rdquo; option in the user chat bubble menu (include country code, e.g. 233XXXXXXXXX).
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <Label>WhatsApp Channel Link</Label>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.support_whatsapp_channel_enabled !== "false"}
                    onClick={() =>
                      setSettings((s) => ({
                        ...s,
                        support_whatsapp_channel_enabled:
                          s.support_whatsapp_channel_enabled === "false" ? "true" : "false",
                      }))
                    }
                    className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                      settings.support_whatsapp_channel_enabled !== "false"
                        ? "bg-emerald-600"
                        : "bg-slate-300 dark:bg-slate-700"
                    }`}
                    title="Show/hide Join WhatsApp Channel in the chat bubble"
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                        settings.support_whatsapp_channel_enabled !== "false" ? "left-[18px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>
                <Input
                  value={settings.support_whatsapp_channel_url ?? ""}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, support_whatsapp_channel_url: e.target.value }))
                  }
                  placeholder="https://whatsapp.com/channel/..."
                />
                <p className="text-[11px] text-slate-400">
                  Used for the &ldquo;Join WhatsApp Channel&rdquo; option in the user chat bubble menu.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <Label>Telegram Channel / Chat Link</Label>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.support_telegram_enabled === "true"}
                    onClick={() =>
                      setSettings((s) => ({
                        ...s,
                        support_telegram_enabled:
                          s.support_telegram_enabled === "true" ? "false" : "true",
                      }))
                    }
                    className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                      settings.support_telegram_enabled === "true"
                        ? "bg-sky-500"
                        : "bg-slate-300 dark:bg-slate-700"
                    }`}
                    title="Show/hide Telegram in the chat bubble"
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                        settings.support_telegram_enabled === "true" ? "left-[18px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>
                <Input
                  value={settings.support_telegram_url ?? ""}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, support_telegram_url: e.target.value }))
                  }
                  placeholder="https://t.me/yourchannel or @yourhandle"
                />
                <p className="text-[11px] text-slate-400">
                  Used for the Telegram option in the user chat bubble menu when toggled on.
                </p>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Live Chat in Chat Bubble
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Show or hide the on-site Live Chat option inside the user chat bubble menu.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.support_live_chat_enabled !== "false"}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      support_live_chat_enabled:
                        s.support_live_chat_enabled === "false" ? "true" : "false",
                    }))
                  }
                  className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                    settings.support_live_chat_enabled !== "false"
                      ? "bg-indigo-600"
                      : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                      settings.support_live_chat_enabled !== "false" ? "left-[18px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
              <div className="space-y-1.5">
                <Label>Payment Unavailable Popup Redirect</Label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "whatsapp", label: "WhatsApp" },
                    { id: "telegram", label: "Telegram" },
                  ].map((opt) => {
                    const active =
                      (settings.payment_unavailable_redirect || "whatsapp") === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setSettings((s) => ({ ...s, payment_unavailable_redirect: opt.id }))
                        }
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? opt.id === "telegram"
                              ? "border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300"
                              : "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        Redirect to {opt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400">
                  Controls whether the &ldquo;Contact Admin&rdquo; button on the Paystack/Moolre Unavailable popup opens WhatsApp or Telegram.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label>Default MoMo Payment Number</Label>
                <Input
                  value={settings.default_momo_number ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, default_momo_number: e.target.value }))}
                  placeholder="024XXXXXXX"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Support Contact Email</Label>
                <Input
                  type="email"
                  value={settings.contact_email ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, contact_email: e.target.value }))}
                  placeholder="spyeboah@gmail.com"
                />
              </div>
            </div>
          </div>
        )}
        {/* Category 6: Billing & Payments */}
        {activeCat === "billing" && (
          <div className="space-y-4">
            {/* Active Payment Processor Switcher */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Active Payment Processor
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Choose which gateway handles online wallet top-ups, Buy Now orders, storefronts, and AFA registrations.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    id: "paystack",
                    name: "Paystack",
                    desc: "Cards, MTN MoMo, Telecel Cash & AT Money via Paystack",
                  },
                  {
                    id: "moolre",
                    name: "Moolre (Moorle)",
                    desc: "Ghana Mobile Money & Web POS payment links via Moolre",
                  },
                ].map((gw) => {
                  const selected = activePaymentGateway === gw.id;
                  return (
                    <button
                      key={gw.id}
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({ ...s, active_payment_gateway: gw.id }))
                      }
                      className={`text-left rounded-xl border p-4 transition-all ${
                        selected
                          ? "border-brand-600 bg-brand-50/70 ring-1 ring-brand-600/30 dark:border-brand-400 dark:bg-brand-500/10"
                          : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {gw.name}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            selected
                              ? "bg-brand-600 text-white"
                              : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                          }`}
                        >
                          {selected ? "Active" : "Select"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{gw.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Paystack Configuration & 4 Control Switches */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Paystack Controls &amp; Settings
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Toggle Paystack globally or per feature, set the processing fee percentage, and copy your webhook &amp; callback URLs.
                </p>
              </div>

              <div className="space-y-3 divide-y divide-slate-100 dark:divide-slate-800">
                {[
                  {
                    key: "paystack_enabled",
                    title: "Paystack Master Switch",
                    desc: "Disable this to completely turn off Paystack across the entire website.",
                    checked: paystackMasterEnabled,
                  },
                  {
                    key: "paystack_orders_enabled",
                    title: "Paystack for Orders (Buy Now / Cart)",
                    desc: "Allow or block Buy Now cart orders from going through Paystack.",
                    checked: paystackOrdersEnabled,
                  },
                  {
                    key: "paystack_afa_enabled",
                    title: "Paystack for AFA Registration",
                    desc: "Allow or block AFA registrations from being paid through Paystack.",
                    checked: paystackAfaEnabled,
                  },
                  {
                    key: "paystack_storefront_enabled",
                    title: "Paystack for Storefront Orders",
                    desc: "Allow or block customer storefront checkout orders through Paystack.",
                    checked: paystackStorefrontEnabled,
                  },
                  {
                    key: "paystack_topup_enabled",
                    title: "Paystack Top-up Enabled",
                    desc: "Enable or disable automatic Paystack wallet top-ups for customers.",
                    checked: paystackTopupEnabled,
                  },
                ].map((item, idx) => (
                  <div
                    key={item.key}
                    className={`flex items-center justify-between gap-4 ${idx > 0 ? "pt-3" : ""}`}
                  >
                    <div>
                      <h4 className="text-sm font-medium text-slate-900 dark:text-white">
                        {item.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.checked}
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          [item.key]: item.checked ? "false" : "true",
                        }))
                      }
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                        item.checked ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                          item.checked ? "left-[22px]" : "left-0.5"
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>

              {/* Dynamic Processing Fee % */}
              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <Label>Paystack Processing Fee (%)</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={settings.paystack_fee_percent ?? "2"}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "" || /^\d*\.?\d*$/.test(val)) {
                        setSettings((s) => ({ ...s, paystack_fee_percent: val }));
                      }
                    }}
                    placeholder="2"
                    className="w-28 font-mono"
                  />
                  {["2", "2.5", "3", "5"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, paystack_fee_percent: preset }))}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        (settings.paystack_fee_percent ?? "2") === preset
                          ? "border-brand-600 bg-brand-600 text-white"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Applied automatically to wallet top-ups, Buy Now cart checkouts, and storefront orders. You can clear and type any percentage (0–25%).
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5">
                  <Label>Min Paystack Top-up (GHS)</Label>
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={settings.paystack_min_topup ?? "10"}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "" || /^\d*\.?\d*$/.test(val)) {
                        setSettings((s) => ({ ...s, paystack_min_topup: val }));
                      }
                    }}
                    placeholder="10"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Max Paystack Top-up (GHS)</Label>
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={settings.paystack_max_topup ?? "5000"}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "" || /^\d*\.?\d*$/.test(val)) {
                        setSettings((s) => ({ ...s, paystack_max_topup: val }));
                      }
                    }}
                    placeholder="5000"
                  />
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <Label>Paystack Secret Key</Label>
                  <button
                    type="button"
                    onClick={() => setShowPaystackKey(!showPaystackKey)}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 inline-flex items-center gap-1 font-medium"
                  >
                    {showPaystackKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showPaystackKey ? "Hide" : "Show"}
                  </button>
                </div>
                <Input
                  type={showPaystackKey ? "text" : "password"}
                  value={settings.paystack_secret_key ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, paystack_secret_key: e.target.value }))}
                  placeholder="sk_live_... or sk_test_..."
                  className="font-mono text-sm"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Stored securely in database settings. Overrides PAYSTACK_SECRET_KEY in environment variables when provided.
                </p>
              </div>

              {/* Paystack Webhook & Callback URLs */}
              <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Paystack Dashboard URLs
                </h4>
                {[
                  { label: "Webhook URL", url: paystackWebhookUrl },
                  { label: "Callback URL (Wallet / Main)", url: paystackCallbackUrl },
                  { label: "Storefront Callback URL", url: paystackStorefrontCallbackUrl },
                ].map((entry) => (
                  <div key={entry.label} className="space-y-1">
                    <Label className="text-xs">{entry.label}</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        type="text"
                        readOnly
                        value={entry.url}
                        className="font-mono text-xs bg-slate-50 dark:bg-slate-800/60"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(entry.url);
                          toast(`${entry.label} copied`, "success");
                        }}
                      >
                        Copy
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Moolre (Moorle) Configuration */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Moolre (Moorle) Payment Gateway
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure your Moolre API credentials to accept Ghana Mobile Money payments when Moolre is selected above.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Moolre API User (`X-API-USER`)</Label>
                  <Input
                    type="text"
                    value={settings.moolre_api_user ?? ""}
                    onChange={(e) => setSettings((s) => ({ ...s, moolre_api_user: e.target.value }))}
                    placeholder="your_moolre_username"
                    className="font-mono text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Moolre Account Number</Label>
                  <Input
                    type="text"
                    value={settings.moolre_account_number ?? ""}
                    onChange={(e) => setSettings((s) => ({ ...s, moolre_account_number: e.target.value }))}
                    placeholder="ACC-XXXXX"
                    className="font-mono text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Moolre Public Key (`X-API-PUBKEY`)</Label>
                  <button
                    type="button"
                    onClick={() => setShowMoolrePubKey(!showMoolrePubKey)}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 inline-flex items-center gap-1 font-medium"
                  >
                    {showMoolrePubKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showMoolrePubKey ? "Hide" : "Show"}
                  </button>
                </div>
                <Input
                  type={showMoolrePubKey ? "text" : "password"}
                  value={settings.moolre_public_key ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, moolre_public_key: e.target.value }))}
                  placeholder="eyJ..."
                  className="font-mono text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Moolre Private Key (`X-API-KEY`, optional)</Label>
                  <button
                    type="button"
                    onClick={() => setShowMoolrePrivKey(!showMoolrePrivKey)}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 inline-flex items-center gap-1 font-medium"
                  >
                    {showMoolrePrivKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showMoolrePrivKey ? "Hide" : "Show"}
                  </button>
                </div>
                <Input
                  type={showMoolrePrivKey ? "text" : "password"}
                  value={settings.moolre_private_key ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, moolre_private_key: e.target.value }))}
                  placeholder="Optional for payouts/statements"
                  className="font-mono text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label>Moolre Webhook Secret (optional)</Label>
                  <button
                    type="button"
                    onClick={() => setShowMoolreWebhookSecret(!showMoolreWebhookSecret)}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 inline-flex items-center gap-1 font-medium"
                  >
                    {showMoolreWebhookSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showMoolreWebhookSecret ? "Hide" : "Show"}
                  </button>
                </div>
                <Input
                  type={showMoolreWebhookSecret ? "text" : "password"}
                  value={settings.moolre_webhook_secret ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, moolre_webhook_secret: e.target.value }))}
                  placeholder="Optional HMAC secret for X-Moolre-Signature"
                  className="font-mono text-sm"
                />
              </div>

              {/* Moolre Controls & Feature Toggles */}
              <div className="space-y-3 divide-y divide-slate-100 dark:divide-slate-800 pt-3 border-t border-slate-100 dark:border-slate-800">
                {[
                  {
                    key: "moolre_enabled",
                    title: "Moolre Master Switch",
                    desc: "Disable this to completely turn off Moolre across the entire website.",
                    checked: settings.moolre_enabled !== "false",
                  },
                  {
                    key: "moolre_orders_enabled",
                    title: "Moolre for Orders (Buy Now / Cart)",
                    desc: "Allow or block Buy Now cart orders from going through Moolre.",
                    checked: settings.moolre_orders_enabled !== "false",
                  },
                  {
                    key: "moolre_afa_enabled",
                    title: "Moolre for AFA Registration",
                    desc: "Allow or block AFA registrations from being paid through Moolre.",
                    checked: settings.moolre_afa_enabled !== "false",
                  },
                  {
                    key: "moolre_storefront_enabled",
                    title: "Moolre for Storefront Orders",
                    desc: "Allow or block customer storefront checkout orders through Moolre.",
                    checked: settings.moolre_storefront_enabled !== "false",
                  },
                  {
                    key: "moolre_topup_enabled",
                    title: "Moolre Top-up Enabled",
                    desc: "Enable or disable automatic Moolre wallet top-ups for customers.",
                    checked: settings.moolre_topup_enabled !== "false",
                  },
                ].map((item, idx) => (
                  <div
                    key={item.key}
                    className={`flex items-center justify-between gap-4 ${idx > 0 ? "pt-3" : ""}`}
                  >
                    <div>
                      <h4 className="text-sm font-medium text-slate-900 dark:text-white">
                        {item.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.checked}
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          [item.key]: item.checked ? "false" : "true",
                        }))
                      }
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                        item.checked ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                          item.checked ? "left-[22px]" : "left-0.5"
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>

              {/* Dynamic Moolre Processing Fee % */}
              <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <Label>Moolre Processing Fee (%)</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={settings.moolre_fee_percent ?? "0"}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "" || /^\d*\.?\d*$/.test(val)) {
                        setSettings((s) => ({ ...s, moolre_fee_percent: val }));
                      }
                    }}
                    placeholder="0"
                    className="w-28 font-mono text-sm"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {["0", "1", "1.5", "2", "2.5", "5"].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, moolre_fee_percent: pct }))}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                          (settings.moolre_fee_percent ?? "0") === pct
                            ? "border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                            : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  Defaults to 0% (no fee). Only applied when Moolre is the active gateway.
                </p>
              </div>

              <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                <Label className="text-xs">Moolre Webhook / Callback URL</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="text"
                    readOnly
                    value={moolreWebhookUrl}
                    className="font-mono text-xs bg-slate-50 dark:bg-slate-800/60"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(moolreWebhookUrl);
                      toast("Moolre Webhook URL copied", "success");
                    }}
                  >
                    Copy
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Category: Email & Brevo */}
        {activeCat === "email" && (
          <div className="space-y-4">
            {/* Brevo API Credentials */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Brevo Email API Configuration
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure Brevo (formerly Sendinblue) as your platform transactional email provider.
                </p>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label>Brevo API Key</Label>
                    <button
                      type="button"
                      onClick={() => setShowBrevoKey(!showBrevoKey)}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 inline-flex items-center gap-1 font-medium"
                    >
                      {showBrevoKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {showBrevoKey ? "Hide" : "Show"}
                    </button>
                  </div>
                  <Input
                    type={showBrevoKey ? "text" : "password"}
                    value={settings.brevo_api_key ?? ""}
                    onChange={(e) => setSettings((s) => ({ ...s, brevo_api_key: e.target.value }))}
                    placeholder="xkeysib-..."
                    className="font-mono text-sm"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Obtain your API key from Brevo dashboard &rarr; SMTP &amp; API &rarr; API Keys.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Brevo Sender Email</Label>
                    <Input
                      type="email"
                      value={settings.brevo_sender_email ?? ""}
                      onChange={(e) => setSettings((s) => ({ ...s, brevo_sender_email: e.target.value }))}
                      placeholder="support@yourdomain.com"
                    />
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Must be a verified sender in your Brevo account.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Brevo Sender Name</Label>
                    <Input
                      value={settings.brevo_sender_name ?? ""}
                      onChange={(e) => setSettings((s) => ({ ...s, brevo_sender_name: e.target.value }))}
                      placeholder="Toppify"
                    />
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Friendly display name shown on outgoing emails.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Login OTP Toggle */}
            <ArkeselSettingsCard settings={settings} setSettings={setSettings} />

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Require Email OTP on Login
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    When enabled, users must enter a 6-digit one-time verification code sent to their email to sign in. Admins are exempt and never require OTP.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={loginOtpEnabled}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      login_otp_enabled: loginOtpEnabled ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    loginOtpEnabled ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      loginOtpEnabled ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Test Email Verification */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Test Email Dispatch
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Verify that your Brevo credentials work properly. Note: Make sure to click &quot;Save Changes&quot; above first.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 items-end">
                <div className="space-y-1.5 flex-1 w-full">
                  <Label>Recipient Email</Label>
                  <Input
                    type="email"
                    value={testEmailTo}
                    onChange={(e) => setTestEmailTo(e.target.value)}
                    placeholder="Leave empty to send to your admin email"
                  />
                </div>
                <Button
                  type="button"
                  onClick={handleSendTestEmail}
                  disabled={sendingTestEmail}
                  variant="outline"
                  className="gap-1.5 shrink-0"
                >
                  {sendingTestEmail ? <Spinner className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                  Send Test Email
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Category 7: API Access */}
        {activeCat === "api" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    API Feature Enabled
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Enable or disable developer API access and application submissions.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={apiFeatureEnabled}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      api_feature_enabled: apiFeatureEnabled ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    apiFeatureEnabled ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      apiFeatureEnabled ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Category: Provider APIs & Routing */}
        {activeCat === "provider_apis" && (
          <ProviderApisSettings
            settings={settings}
            setSettings={setSettings}
            onSave={save}
            saving={saving}
          />
        )}

        {/* Category 8: Send Claim / MoMo */}
        {activeCat === "momo" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Send Claim Enabled
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Master kill switch for send-claim feature.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.send_claim_enabled === "true"}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      send_claim_enabled: s.send_claim_enabled === "true" ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    settings.send_claim_enabled === "true" ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      settings.send_claim_enabled === "true" ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5">
                  <Label>Min Claim Amount (GHS)</Label>
                  <Input
                    type="number"
                    value={settings.send_claim_min_amount ?? "1"}
                    onChange={(e) => setSettings((s) => ({ ...s, send_claim_min_amount: e.target.value }))}
                    placeholder="1"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Max Claim Amount (GHS)</Label>
                  <Input
                    type="number"
                    value={settings.send_claim_max_amount ?? "5000"}
                    onChange={(e) => setSettings((s) => ({ ...s, send_claim_max_amount: e.target.value }))}
                    placeholder="5000"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Expiry Hours</Label>
                  <Input
                    type="number"
                    value={settings.send_claim_expiry_hours ?? "168"}
                    onChange={(e) => setSettings((s) => ({ ...s, send_claim_expiry_hours: e.target.value }))}
                    placeholder="168"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Category 9: Wallet & Withdrawals */}
        {activeCat === "wallet" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Withdrawal Feature Enabled
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Allow or block MoMo withdrawals across Storefront and Affiliate wallets.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.storefront_withdrawal_enabled !== "false"}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      storefront_withdrawal_enabled:
                        s.storefront_withdrawal_enabled === "false" ? "true" : "false",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                    settings.storefront_withdrawal_enabled !== "false"
                      ? "bg-brand-600"
                      : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      settings.storefront_withdrawal_enabled !== "false" ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Auto-Approve Withdrawals
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Auto-approve storefront withdrawal requests without manual admin review.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.storefront_auto_approve_withdrawal === "true"}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      storefront_auto_approve_withdrawal: s.storefront_auto_approve_withdrawal === "true" ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                    settings.storefront_auto_approve_withdrawal === "true" ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      settings.storefront_auto_approve_withdrawal === "true" ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <Label className="text-sm font-semibold text-slate-900 dark:text-white">
                      Withdrawal Fee Type
                    </Label>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Choose whether MoMo withdrawal fees are charged as a percentage or a fixed GHS amount.
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-1 self-start">
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({ ...s, storefront_withdrawal_fee_type: "PERCENT" }))
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        (settings.storefront_withdrawal_fee_type ?? "PERCENT") !== "FIXED"
                          ? "bg-brand-600 text-white shadow-sm"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      Percentage (%)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({ ...s, storefront_withdrawal_fee_type: "FIXED" }))
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        settings.storefront_withdrawal_fee_type === "FIXED"
                          ? "bg-brand-600 text-white shadow-sm"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      Fixed Fee (GHS)
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                {settings.storefront_withdrawal_fee_type === "FIXED" ? (
                  <div className="space-y-1.5">
                    <Label>Fixed Withdrawal Fee (GHS)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={settings.storefront_withdrawal_fee_fixed ?? "0"}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, storefront_withdrawal_fee_fixed: e.target.value }))
                      }
                      placeholder="0.00"
                    />
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {["0", "1", "2", "3", "5", "10"].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({ ...s, storefront_withdrawal_fee_fixed: amt }))
                          }
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                            (settings.storefront_withdrawal_fee_fixed ?? "0") === amt
                              ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                              : "border-slate-200 dark:border-slate-700 text-slate-500 hover:border-slate-300"
                          }`}
                        >
                          GHS {amt}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Flat GHS fee deducted per MoMo withdrawal (GHS 0 = no fee).
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label>Withdrawal Fee Percent (%)</Label>
                    <Input
                      type="number"
                      min="0"
                      max="99"
                      step="0.1"
                      value={settings.storefront_withdrawal_fee_percent ?? "0"}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, storefront_withdrawal_fee_percent: e.target.value }))
                      }
                      placeholder="0"
                    />
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {["0", "1", "1.5", "2", "2.5", "5"].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({ ...s, storefront_withdrawal_fee_percent: pct }))
                          }
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                            (settings.storefront_withdrawal_fee_percent ?? "0") === pct
                              ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
                              : "border-slate-200 dark:border-slate-700 text-slate-500 hover:border-slate-300"
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Percentage deducted from MoMo withdrawals (0% = no fee).
                    </p>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>Min Withdrawal (GHS)</Label>
                  <Input
                    type="number"
                    min="1"
                    step="0.01"
                    value={settings.storefront_min_withdrawal ?? "50"}
                    onChange={(e) => setSettings((s) => ({ ...s, storefront_min_withdrawal: e.target.value }))}
                    placeholder="50"
                  />
                  <p className="text-[11px] text-slate-400">
                    Minimum amount a user can request per MoMo withdrawal.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label>Max Single Withdrawal (GHS)</Label>
                  <Input
                    type="number"
                    min="1"
                    step="0.01"
                    value={settings.storefront_max_withdrawal ?? "10000"}
                    onChange={(e) => setSettings((s) => ({ ...s, storefront_max_withdrawal: e.target.value }))}
                    placeholder="10000"
                  />
                  <p className="text-[11px] text-slate-400">
                    Maximum amount allowed in a single MoMo withdrawal request.
                  </p>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Compulsory Min Withdrawal Percentage (%)</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={settings.storefront_min_withdrawal_percent ?? "0"}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        storefront_min_withdrawal_percent: e.target.value,
                      }))
                    }
                    placeholder="0"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[0, 50, 70, 80, 90, 100].map((pct) => {
                      const active = Number(settings.storefront_min_withdrawal_percent ?? 0) === pct;
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({
                              ...s,
                              storefront_min_withdrawal_percent: String(pct),
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                            active
                              ? "border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                              : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {pct === 0 ? "0% (Off)" : `${pct}%`}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Forces users withdrawing to MoMo (both <strong>Storefront</strong> and <strong>Affiliate</strong>) to withdraw at least this % of their withdrawable balance (e.g. <strong>80%</strong> means a user with GHS 1,000 must withdraw GHS 800–1,000). Set <strong>0%</strong> to disable. Wallet transfers stay unrestricted.
                  </p>
                </div>
              </div>
              {/* Main Wallet Transfer Exception Toggle */}
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 dark:border-amber-800/60 dark:bg-amber-950/20">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      Allow Main Wallet Transfer (Exception)
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      When <strong>ON</strong>: shows a <strong>Transfer</strong> button next to Top up. Users <strong>with a storefront</strong> move their full main balance to their Storefront Wallet to withdraw via MoMo. Users <strong>without a storefront</strong> enter their MoMo number, verify via SMS OTP, and submit a payout request to Admin. When <strong>OFF</strong>: completely hidden.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.main_wallet_transfer_enabled === "true"}
                    onClick={() =>
                      setSettings((s) => ({
                        ...s,
                        main_wallet_transfer_enabled:
                          s.main_wallet_transfer_enabled === "true" ? "false" : "true",
                      }))
                    }
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-bold shrink-0 cursor-pointer transition ${
                      settings.main_wallet_transfer_enabled === "true"
                        ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                        : "border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    <span
                      className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                        settings.main_wallet_transfer_enabled === "true"
                          ? "bg-emerald-500"
                          : "bg-slate-300 dark:bg-slate-600"
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                          settings.main_wallet_transfer_enabled === "true"
                            ? "translate-x-3.5"
                            : "translate-x-0.5"
                        }`}
                      />
                    </span>
                    <span>
                      {settings.main_wallet_transfer_enabled === "true" ? "ON" : "OFF"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Bypass Minimum Withdrawal (Selected Users or Global) */}
              <WithdrawalBypassCard
                bypassAll={settings.storefront_min_withdrawal_bypass_all === "true"}
                bypassUserIdsJson={settings.storefront_min_withdrawal_bypass_user_ids || "[]"}
                onChange={(patch) => setSettings((s) => ({ ...s, ...patch }))}
              />

              {/* Balance-Based 2-Tier Fee Rule Toggle */}
              <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-800/60 dark:bg-indigo-950/20 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      Balance-Based 2-Tier Fee Rule
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      When <strong>ON</strong>: withdrawals from <strong>0% to 30%</strong> of the user&apos;s actual balance are capped at <strong>GHS 1.00</strong>; withdrawals <strong>above 30%</strong> pay <strong>1%</strong>. When <strong>OFF</strong>: falls back to the configured fee rule (fixed GHS or %).
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.storefront_withdrawal_balance_tier_enabled === "true"}
                    onClick={() =>
                      setSettings((s) => ({
                        ...s,
                        storefront_withdrawal_balance_tier_enabled:
                          s.storefront_withdrawal_balance_tier_enabled === "true" ? "false" : "true",
                      }))
                    }
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-bold shrink-0 cursor-pointer transition ${
                      settings.storefront_withdrawal_balance_tier_enabled === "true"
                        ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                        : "border-slate-300 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    <span
                      className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                        settings.storefront_withdrawal_balance_tier_enabled === "true"
                          ? "bg-emerald-500"
                          : "bg-slate-300 dark:bg-slate-600"
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                          settings.storefront_withdrawal_balance_tier_enabled === "true"
                            ? "translate-x-3.5"
                            : "translate-x-0.5"
                        }`}
                      />
                    </span>
                    <span>
                      {settings.storefront_withdrawal_balance_tier_enabled === "true" ? "ON" : "OFF"}
                    </span>
                  </button>
                </div>
              </div>

              <p className="rounded-xl bg-slate-50 dark:bg-slate-800/50 px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400">
                Active fee mode:{" "}
                <strong>
                  {settings.storefront_withdrawal_balance_tier_enabled === "true"
                    ? "Balance 2-Tier (0–30% = GHS 1.00, >30% = 1%)"
                    : settings.storefront_withdrawal_fee_type === "FIXED"
                      ? `Fixed GHS ${Number(settings.storefront_withdrawal_fee_fixed || 0).toFixed(2)}`
                      : `${Number(settings.storefront_withdrawal_fee_percent || 0)}%`}
                </strong>
                . These rules apply to both <strong>Storefront</strong> and <strong>Affiliate</strong> MoMo withdrawals. Instant transfers to Main/Storefront Wallet remain <strong>0% fee</strong>.
              </p>
            </div>
          </div>
        )}

        {/* Category 10: Maintenance */}
        {activeCat === "maintenance" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Maintenance Mode
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    When ON, non-admin users accessing /dashboard/* see a maintenance page instead.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.maintenance_mode_enabled === "true"}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      maintenance_mode_enabled: s.maintenance_mode_enabled === "true" ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    settings.maintenance_mode_enabled === "true" ? "bg-red-500" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      settings.maintenance_mode_enabled === "true" ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Category 11: Security */}
        {activeCat === "security" && (
          <div className="space-y-4">
            {/* Login OTP Requirement Toggle */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Require Email OTP on Login
                    </h3>
                    <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                      Admin Exempt
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    When enabled, users must enter a 6-digit one-time verification code sent to their email to sign in. Admins log in directly without OTP.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={loginOtpEnabled}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      login_otp_enabled: loginOtpEnabled ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    loginOtpEnabled ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      loginOtpEnabled ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Platform Security Rules
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2">
                <div className="space-y-1.5">
                  <Label>Max Login Attempts</Label>
                  <Input
                    type="number"
                    value={settings.max_login_attempts ?? "5"}
                    onChange={(e) => setSettings((s) => ({ ...s, max_login_attempts: e.target.value }))}
                    placeholder="5"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Login Lockout Duration (Minutes)</Label>
                  <Input
                    type="number"
                    value={settings.login_lockout_minutes ?? "15"}
                    onChange={(e) => setSettings((s) => ({ ...s, login_lockout_minutes: e.target.value }))}
                    placeholder="15"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Password Reset Expiry (Minutes)</Label>
                  <Input
                    type="number"
                    value={settings.password_reset_expiry_minutes ?? "60"}
                    onChange={(e) => setSettings((s) => ({ ...s, password_reset_expiry_minutes: e.target.value }))}
                    placeholder="60"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>API Rate Limit (per minute)</Label>
                  <Input
                    type="number"
                    value={settings.api_rate_limit_per_minute ?? "60"}
                    onChange={(e) => setSettings((s) => ({ ...s, api_rate_limit_per_minute: e.target.value }))}
                    placeholder="60"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Category 12: Notifications & Contact */}
        {activeCat === "notifications" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Support & Communications
              </h3>
              <div className="space-y-1.5">
                <Label>Support Phone Number</Label>
                <Input
                  value={settings.support_phone ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, support_phone: e.target.value }))}
                  placeholder="233XXXXXXXXX"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Support Telegram</Label>
                <Input
                  value={settings.support_telegram ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, support_telegram: e.target.value }))}
                  placeholder="@toppify"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Support Email</Label>
                <Input
                  value={settings.support_email ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, support_email: e.target.value }))}
                  placeholder="spyeboah@gmail.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Footer Text</Label>
                <Input
                  value={settings.footer_text ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, footer_text: e.target.value }))}
                  placeholder="Powered by Toppify"
                />
              </div>
            </div>
          </div>
        )}

        {/* Category 13: Reports */}
        {activeCat === "reports" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    User Reports Enabled
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Allow users to submit "not received" reports.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.reports_enabled === "true"}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      reports_enabled: s.reports_enabled === "true" ? "false" : "true",
                    }))
                  }
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    settings.reports_enabled === "true" ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      settings.reports_enabled === "true" ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5">
                  <Label>Not Received Window (Hours)</Label>
                  <Input
                    type="number"
                    value={settings.report_not_received_window_hours ?? "24"}
                    onChange={(e) => setSettings((s) => ({ ...s, report_not_received_window_hours: e.target.value }))}
                    placeholder="24"
                  />
                  <p className="text-[11px] text-slate-400">Hours after order completes that user can report</p>
                </div>
                <div className="space-y-1.5">
                  <Label>Max Date Range for Admin Queries (Days)</Label>
                  <Input
                    type="number"
                    value={settings.reports_max_date_range_days ?? "90"}
                    onChange={(e) => setSettings((s) => ({ ...s, reports_max_date_range_days: e.target.value }))}
                    placeholder="90"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Auto-close Unresolved Reports After (Days)</Label>
                  <Input
                    type="number"
                    value={settings.report_auto_close_days ?? "7"}
                    onChange={(e) => setSettings((s) => ({ ...s, report_auto_close_days: e.target.value }))}
                    placeholder="7"
                  />
                </div>
              </div>
            </div>
          </div>
        )}


      </div>
    </div>
  );
}
