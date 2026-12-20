"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/toast";
import { MessageSquare, Eye, EyeOff, Send, Loader2 } from "lucide-react";

interface ArkeselSettingsCardProps {
  settings: Record<string, string>;
  setSettings: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}

export function ArkeselSettingsCard({ settings, setSettings }: ArkeselSettingsCardProps) {
  const { toast } = useToast();
  const [showKey, setShowKey] = React.useState(false);
  const [testPhone, setTestPhone] = React.useState("");
  const [testSenderTarget, setTestSenderTarget] = React.useState<"main" | "subagent">("main");
  const [sendingTest, setSendingTest] = React.useState(false);

  const isEnabled = settings.arkesel_enabled === "true";

  const handleSendTestSms = async () => {
    if (!testPhone.trim()) {
      toast("Enter a phone number to send a test SMS.", "error");
      return;
    }
    const targetSenderId =
      testSenderTarget === "subagent"
        ? settings.arkesel_sub_agent_sender_id?.trim() || settings.arkesel_sender_id?.trim() || undefined
        : settings.arkesel_sender_id?.trim() || undefined;
    setSendingTest(true);
    try {
      const res = await fetch("/api/admin/sms/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toPhone: testPhone.trim(),
          apiKey: settings.arkesel_api_key?.trim() || undefined,
          senderId: targetSenderId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to send test SMS", "error");
        return;
      }
      toast(json.message || "Test SMS sent successfully!", "success");
    } catch {
      toast("Network error while sending test SMS", "error");
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquare className="h-4 w-4 text-[#0D9488] dark:text-[#14B8A6]" />
              Arkesel SMS Gateway (Verification &amp; Password Reset)
            </CardTitle>
            <CardDescription className="mt-1">
              When enabled, SMS phone verification becomes mandatory for every new sign-up, and users can recover passwords via SMS or Email.
            </CardDescription>
          </div>
          <label className="inline-flex items-center gap-2.5 cursor-pointer shrink-0 select-none">
            <input
              type="checkbox"
              checked={isEnabled}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  arkesel_enabled: e.target.checked ? "true" : "false",
                }))
              }
              className="h-4 w-4 rounded border-slate-300 accent-[#4F46E5]"
            />
            <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {isEnabled ? "Enabled" : "Disabled"}
            </span>
          </label>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Arkesel API Key
              </label>
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 inline-flex items-center gap-1 font-medium cursor-pointer"
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showKey ? "Hide" : "Show"}
              </button>
            </div>
            <Input
              type={showKey ? "text" : "password"}
              value={settings.arkesel_api_key ?? ""}
              onChange={(e) => setSettings((s) => ({ ...s, arkesel_api_key: e.target.value }))}
              placeholder="Enter Arkesel SMS API v2 key"
              className="font-mono text-sm"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Generate your key from Arkesel Dashboard &rarr; SMS API.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Sender ID (max 11 chars)
            </label>
            <Input
              type="text"
              maxLength={11}
              value={settings.arkesel_sender_id ?? ""}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  arkesel_sender_id: e.target.value.slice(0, 11),
                }))
              }
              placeholder="Toppify"
              className="text-sm"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Used for regular users. Must be approved on Arkesel.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Sub-Agent Sender ID (max 11 chars)
            </label>
            <Input
              type="text"
              maxLength={11}
              value={settings.arkesel_sub_agent_sender_id ?? ""}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  arkesel_sub_agent_sender_id: e.target.value.slice(0, 11),
                }))
              }
              placeholder="e.g. ToppifyAgt"
              className="text-sm"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Used for all sub-agents (referred users). Falls back to main Sender ID if blank.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1">
            <Input
              type="tel"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="Test phone number (e.g. 0575097872)"
              className="font-mono text-sm bg-white dark:bg-[#11141D]"
            />
          </div>
          <select
            value={testSenderTarget}
            onChange={(e) => setTestSenderTarget(e.target.value as "main" | "subagent")}
            aria-label="Test Sender ID"
            className="h-9 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] px-2.5 text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC] shrink-0"
          >
            <option value="main">Main Sender ID</option>
            <option value="subagent">Sub-Agent Sender ID</option>
          </select>
          <Button
            type="button"
            variant="outline"
            onClick={handleSendTestSms}
            disabled={sendingTest}
            className="gap-2 shrink-0 cursor-pointer"
          >
            {sendingTest ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Send Test SMS
          </Button>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] p-3.5 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              Require SMS OTP on Login (Optional)
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Off by default. When turned on, non-admin users must enter an SMS code sent to their phone every time they sign in.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer shrink-0 select-none">
            <input
              type="checkbox"
              checked={settings.login_phone_otp_enabled === "true"}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  login_phone_otp_enabled: e.target.checked ? "true" : "false",
                }))
              }
              className="h-4 w-4 rounded border-slate-300 accent-[#0D9488]"
            />
            <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {settings.login_phone_otp_enabled === "true" ? "On" : "Off"}
            </span>
          </label>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Remember to click <strong>Save Settings</strong> on this page after changing your Arkesel settings.
        </p>
      </CardContent>
    </Card>
  );
}
