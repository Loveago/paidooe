"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  Megaphone,
  Save,
  Sparkles,
  ImagePlus,
  Trash2,
  Eye,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";
import { StorefrontSpinConfigCard } from "@/components/storefront/storefront-spin-config-card";
import { StorefrontSpinPoolCard } from "@/components/storefront/storefront-spin-pool-card";

interface PopupState {
  enabled: boolean;
  title: string;
  message: string;
  imageUrl: string | null;
  buttonLabel: string;
  buttonUrl: string;
}

const PRESET_NOTICES = [
  "🔥 Instant MoMo checkout — high-speed non-expiry data delivered in seconds.",
  "⚡ 24/7 Automated telecom fulfillment across MTN, Telecel, and AirtelTigo.",
  "🎉 Flash Promo active! Special discounted bundle packages available today.",
  "⚠️ Network notice: Telecel gateway processing is experiencing brief delays.",
  "📞 Questions or inquiries? Reach our live WhatsApp helpdesk anytime!",
];

export default function StorefrontNotificationsPage() {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const [notice, setNotice] = useState("");
  const [popup, setPopup] = useState<PopupState>({
    enabled: false,
    title: "",
    message: "",
    imageUrl: null,
    buttonLabel: "Got it",
    buttonUrl: "",
  });

  useEffect(() => {
    fetch("/api/storefront/notifications", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) {
          setNotice(json.notice || "");
          if (json.popup) {
            setPopup({
              enabled: Boolean(json.popup.enabled),
              title: json.popup.title || "",
              message: json.popup.message || "",
              imageUrl: json.popup.imageUrl || null,
              buttonLabel: json.popup.buttonLabel || "Got it",
              buttonUrl: json.popup.buttonUrl || "",
            });
          }
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleImageUpload = async (file: File) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/storefront/popup-upload", {
        method: "POST",
        body: form,
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Image upload failed.", "error");
        return;
      }
      setPopup((p) => ({ ...p, imageUrl: json.url }));
      toast("Pop-up image uploaded!", "success");
    } catch {
      toast("Upload failed. Please try again.", "error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/storefront/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notice, popup }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to save notifications.", "error");
        return;
      }
      toast("Storefront notifications saved!", "success");
    } catch {
      toast("Error saving storefront notifications.", "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="h-7 w-7 text-indigo-600" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Header */}
      <div className="rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-6 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/10 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <Bell className="h-3.5 w-3.5" />
              Customer Alerts
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            Storefront Notifications &amp; Pop-Ups
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
            Manage your top marquee banner notice and schedule an eye-catching pop-up notification (with optional image) for shoppers visiting your storefront.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-5 text-xs font-bold text-white shadow-sm disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save All Changes"}
        </button>
      </div>

      {/* Marquee Notice Banner */}
      <div className="rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
              Marquee Notice Banner
            </h2>
          </div>
          {notice && (
            <button
              type="button"
              onClick={() => setNotice("")}
              className="text-xs font-bold text-rose-500 hover:underline cursor-pointer"
            >
              Clear Notice
            </button>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
            Notice Text ({notice.length}/300 characters)
          </label>
          <input
            value={notice}
            onChange={(e) => setNotice(e.target.value)}
            maxLength={300}
            placeholder="⚡ Fast MoMo checkout — bundles delivered instantly to any network."
            className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3.5 text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500"
          />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#162740] bg-slate-100 dark:bg-[#060b13] px-4 py-2.5">
          <div className="flex items-center justify-center gap-2 text-xs font-medium">
            <span className="rounded-md bg-indigo-600/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
              ALERT
            </span>
            <span className="truncate text-slate-700 dark:text-slate-300">
              {notice.trim() || "⚡ Fast MoMo checkout — bundles delivered instantly to any network."}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            <span>Quick Templates</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_NOTICES.map((tmpl, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setNotice(tmpl)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-left text-[11px] text-slate-700 dark:text-slate-300 hover:border-indigo-500 cursor-pointer"
              >
                {tmpl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Pop-Up Notification (with Image) */}
      <div className="rounded-3xl border border-slate-200 dark:border-[#162740] bg-white dark:bg-[#0b1322] p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="h-4 w-4 text-emerald-500" />
              Pop-Up Notification
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Appears as a modal pop-up when visitors open your storefront. Toggle ON or OFF anytime.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowPreview(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              Preview
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={popup.enabled}
              onClick={() => setPopup((p) => ({ ...p, enabled: !p.enabled }))}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold cursor-pointer transition",
                popup.enabled
                  ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              )}
            >
              <span
                className={cn(
                  "relative inline-flex h-5 w-9 items-center rounded-full transition-colors",
                  popup.enabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform",
                    popup.enabled ? "translate-x-4.5" : "translate-x-1"
                  )}
                />
              </span>
              <span>{popup.enabled ? "Active (ON)" : "Off"}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Fields */}
          <div className="lg:col-span-7 space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Pop-Up Headline
              </label>
              <input
                type="text"
                value={popup.title}
                onChange={(e) => setPopup((p) => ({ ...p, title: e.target.value }))}
                maxLength={120}
                placeholder="e.g. Weekend Mega Promo!"
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Message
              </label>
              <textarea
                rows={4}
                value={popup.message}
                onChange={(e) => setPopup((p) => ({ ...p, message: e.target.value }))}
                maxLength={800}
                placeholder="Write a message for your storefront visitors..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-3 text-xs outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Button Label
                </label>
                <input
                  type="text"
                  value={popup.buttonLabel}
                  onChange={(e) => setPopup((p) => ({ ...p, buttonLabel: e.target.value }))}
                  maxLength={40}
                  placeholder="Got it"
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3 text-xs outline-none focus:border-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Button Link (Optional)
                </label>
                <input
                  type="text"
                  value={popup.buttonUrl}
                  onChange={(e) => setPopup((p) => ({ ...p, buttonUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3 text-xs outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Image Upload */}
          <div className="lg:col-span-5 space-y-3">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              Pop-Up Image (Optional)
            </label>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImageUpload(file);
              }}
            />

            {popup.imageUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={popup.imageUrl}
                  alt="Pop-up preview"
                  className="h-44 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setPopup((p) => ({ ...p, imageUrl: null }))}
                  className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" /> Remove
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="flex h-44 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40 text-xs text-slate-500 hover:border-indigo-500 hover:text-indigo-600 transition cursor-pointer"
              >
                {uploading ? (
                  <Spinner className="h-6 w-6 text-indigo-600" />
                ) : (
                  <ImagePlus className="h-7 w-7 opacity-60" />
                )}
                <span className="font-semibold">
                  {uploading ? "Uploading..." : "Click to upload image"}
                </span>
                <span className="text-[11px] opacity-75">PNG, JPG, WEBP, GIF · Max 5MB</span>
              </button>
            )}

            <input
              type="text"
              value={popup.imageUrl || ""}
              onChange={(e) => setPopup((p) => ({ ...p, imageUrl: e.target.value || null }))}
              placeholder="Or paste an image URL (https://...)"
              className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3 text-[11px] font-mono outline-none focus:border-indigo-500"
            />
          </div>
        </div>
      </div>

      {/* Customer Spin & Win & Promo Codes (independent of the form above) */}
      <StorefrontSpinConfigCard />
      <StorefrontSpinPoolCard />

      {/* Live Preview Modal */}
      {showPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
          onClick={() => setShowPreview(false)}
        >
          <div
            className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {popup.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={popup.imageUrl} alt="Preview" className="max-h-64 w-full object-cover" />
            )}
            <div className="p-6 text-center space-y-3">
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                {popup.title || "Your Pop-Up Title"}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">
                {popup.message || "Your pop-up message will appear here for shoppers visiting your storefront."}
              </p>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="w-full h-10 rounded-xl bg-indigo-600 text-xs font-bold text-white cursor-pointer"
              >
                {popup.buttonLabel || "Got it"}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
