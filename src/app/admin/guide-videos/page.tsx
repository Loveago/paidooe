"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PlaySquare, Plus, Trash2, ExternalLink, RefreshCw } from "lucide-react";
import { useToast } from "@/components/toast";
import { Spinner } from "@/components/shared";

interface VideoItem {
  id: string;
  title: string;
  youtubeUrl: string;
  videoId: string;
  description: string;
  category: string;
  sortOrder: number;
  createdAt: string;
}

export default function AdminGuideVideosPage() {
  const { toast } = useToast();
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [category, setCategory] = useState("Getting Started");
  const [sortOrder, setSortOrder] = useState("");
  const [orderDrafts, setOrderDrafts] = useState<Record<string, string>>({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [description, setDescription] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/guide/videos", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      const list: VideoItem[] = Array.isArray(json.videos) ? json.videos : [];
      setVideos(list);
      const drafts: Record<string, string> = {};
      for (const item of list) drafts[item.id] = String(item.sortOrder ?? 1);
      setOrderDrafts(drafts);
    } catch {
      toast("Failed to load video guides.", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !youtubeUrl.trim()) {
      toast("Enter both a header title and a YouTube link.", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/guide/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          youtubeUrl,
          category,
          description,
          sortOrder: sortOrder.trim() !== "" ? Number(sortOrder) : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Could not add video.", "error");
        return;
      }
      toast("Video guide added!", "success");
      setTitle("");
      setYoutubeUrl("");
      setDescription("");
      setSortOrder("");
      void load();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOrder = async (id: string) => {
    const raw = orderDrafts[id];
    const num = Math.max(0, Math.floor(Number(raw) || 0));
    setSavingOrderId(id);
    try {
      const res = await fetch("/api/guide/videos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, sortOrder: num }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast(json.error || "Could not update order.", "error");
        return;
      }
      toast(`Sort order updated to #${num}`, "success");
      void load();
    } finally {
      setSavingOrderId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Remove this video guide from the user tutorial page?")) return;
    const res = await fetch("/api/guide/videos", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      toast("Video guide removed.", "success");
      void load();
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <PlaySquare className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Video Guide Manager
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add YouTube links with headers — they appear under <strong>Short Video Guides</strong> on the user Guide page.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            href="/dashboard/guide"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View Guide Page
          </Link>
        </div>
      </div>

      {/* Add YouTube Video Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4"
      >
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Add Short Video Guide (YouTube)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Video Header / Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. How to Buy Your First Bundle"
              required
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="Getting Started">Getting Started</option>
              <option value="Buy Now">Buy Now</option>
              <option value="Bulk Order">Bulk Order</option>
              <option value="Storefront">Storefront</option>
              <option value="Affiliate">Affiliate</option>
              <option value="Wallet & Billing">Wallet &amp; Billing</option>
              <option value="MTN Verification">MTN Verification</option>
              <option value="Spin & Win">Spin &amp; Win</option>
              <option value="Tutorial Guide">Tutorial Guide</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Sort Order (1 = First, 2 = Second...)
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value.replace(/\D/g, ""))}
              placeholder={`e.g. ${videos.length + 1}`}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-mono font-bold dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              YouTube Link (watch, youtu.be, or shorts URL)
            </label>
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
              required
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-mono dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Short Description (Optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief 1-sentence summary shown below the video"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {saving ? "Adding..." : "Add Video Guide"}
        </button>
      </form>

      {/* Published Videos */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-6 w-6 text-rose-600" />
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 py-12 text-center text-xs text-slate-400">
          No video guides added yet. Paste a YouTube link above to publish your first one!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {videos.map((v) => (
            <div
              key={v.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm"
            >
              <div className="aspect-video w-full bg-slate-950">
                <iframe
                  src={`https://www.youtube.com/embed/${v.videoId}`}
                  title={v.title}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
              <div className="p-4 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span className="inline-block rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-mono font-bold text-indigo-700 dark:text-indigo-300">
                      #{v.sortOrder}
                    </span>
                    <span className="inline-block rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                      {v.category}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{v.title}</h3>
                  {v.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{v.description}</p>
                  )}
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-500">Order:</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={orderDrafts[v.id] ?? String(v.sortOrder)}
                      onChange={(e) =>
                        setOrderDrafts((prev) => ({
                          ...prev,
                          [v.id]: e.target.value.replace(/\D/g, ""),
                        }))
                      }
                      className="h-7 w-14 rounded-lg border border-slate-200 bg-slate-50 px-2 text-center font-mono text-[11px] font-bold dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={savingOrderId === v.id}
                      onClick={() => void handleSaveOrder(v.id)}
                      className="h-7 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-2.5 text-[10px] font-bold text-white disabled:opacity-50 cursor-pointer"
                    >
                      {savingOrderId === v.id ? "..." : "Save"}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(v.id)}
                  className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                  title="Delete video"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
