"use client";

import * as React from "react";
import { X, Loader2, RefreshCw, Store, Package, Save } from "lucide-react";
import { useToast } from "@/components/toast";
import { cleanDomain } from "@/lib/storefront-utils";

interface StorefrontProductItem {
  id: string;
  sellingPrice: number; // pesewas
  isActive: boolean;
  ownerCostGHS?: number | null;
  dataPackage: {
    id: string;
    name: string;
    network: string;
    gbAmount: number;
    retailPriceGHS: number | null;
    active: boolean;
  };
}

interface StorefrontDetail {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  phone: string | null;
  whatsapp: string | null;
  whatsappGroupLink: string | null;
  email: string | null;
  location: string | null;
  contactText: string | null;
  whatsappLabel: string | null;
  notice: string | null;
  rejectionNote: string | null;
  status: string;
  isActive: boolean;
  reviewsEnabled: boolean;
  afaEnabled: boolean;
  afaPricePesewas: number | null;
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    username: string | null;
  };
  products: StorefrontProductItem[];
  _count: { orders: number; reviews: number };
}

export function EditStorefrontModal({
  storefrontId,
  initialTab = "details",
  onClose,
  onSaved,
}: {
  storefrontId: string | null;
  initialTab?: "details" | "packages";
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const storefrontDomain = cleanDomain(process.env.NEXT_PUBLIC_STOREFRONT_DOMAIN, "localhost:3000");

  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);
  const [tab, setTab] = React.useState<"details" | "packages">(initialTab);
  const [detail, setDetail] = React.useState<StorefrontDetail | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pkgFilter, setPkgFilter] = React.useState("ALL");
  const [bulkMarkup, setBulkMarkup] = React.useState("");

  // Form fields
  const [name, setName] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [status, setStatus] = React.useState("ENABLED");
  const [isActive, setIsActive] = React.useState(true);
  const [phone, setPhone] = React.useState("");
  const [whatsapp, setWhatsapp] = React.useState("");
  const [whatsappGroupLink, setWhatsappGroupLink] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [location, setLocation] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [contactText, setContactText] = React.useState("");
  const [whatsappLabel, setWhatsappLabel] = React.useState("");
  const [rejectionNote, setRejectionNote] = React.useState("");
  const [reviewsEnabled, setReviewsEnabled] = React.useState(true);
  const [afaEnabled, setAfaEnabled] = React.useState(false);
  const [afaPriceGHS, setAfaPriceGHS] = React.useState("");

  // Editable products map: id -> { priceGHS, isActive }
  const [productEdits, setProductEdits] = React.useState<
    Record<string, { priceGHS: string; isActive: boolean }>
  >({});

  const hydrate = (sf: StorefrontDetail) => {
    setDetail(sf);
    setName(sf.name || "");
    setSlug(sf.slug || "");
    setStatus(sf.status || "ENABLED");
    setIsActive(sf.isActive !== false);
    setPhone(sf.phone || "");
    setWhatsapp(sf.whatsapp || "");
    setWhatsappGroupLink(sf.whatsappGroupLink || "");
    setEmail(sf.email || "");
    setLocation(sf.location || "");
    setDescription(sf.description || "");
    setNotice(sf.notice || "");
    setContactText(sf.contactText || "");
    setWhatsappLabel(sf.whatsappLabel || "");
    setRejectionNote(sf.rejectionNote || "");
    setReviewsEnabled(sf.reviewsEnabled !== false);
    setAfaEnabled(Boolean(sf.afaEnabled));
    setAfaPriceGHS(sf.afaPricePesewas != null ? String(sf.afaPricePesewas / 100) : "");

    const edits: Record<string, { priceGHS: string; isActive: boolean }> = {};
    for (const p of sf.products || []) {
      edits[p.id] = {
        priceGHS: (p.sellingPrice / 100).toFixed(2),
        isActive: p.isActive,
      };
    }
    setProductEdits(edits);
  };

  React.useEffect(() => {
    if (!storefrontId) {
      setDetail(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    setTab(initialTab);
    fetch(`/api/admin/storefronts/${storefrontId}`, { cache: "no-store" })
      .then(async (res) => {
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d?.error || "Failed to load storefront");
        hydrate(d.storefront);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load storefront"))
      .finally(() => setLoading(false));
  }, [storefrontId, initialTab]);

  if (!storefrontId) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSaving(true);
    try {
      const productsPayload = detail.products.map((p) => {
        const edit = productEdits[p.id];
        const parsedGHS = edit ? Number(edit.priceGHS) : p.sellingPrice / 100;
        const safePesewas = Number.isFinite(parsedGHS) && parsedGHS >= 0
          ? Math.round(parsedGHS * 100)
          : p.sellingPrice;
        return {
          id: p.id,
          sellingPrice: safePesewas,
          isActive: edit ? edit.isActive : p.isActive,
        };
      });

      const res = await fetch(`/api/admin/storefronts/${detail.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim(),
          status,
          isActive,
          phone: phone.trim() || null,
          whatsapp: whatsapp.trim() || null,
          whatsappGroupLink: whatsappGroupLink.trim() || null,
          email: email.trim() || null,
          location: location.trim() || null,
          description: description.trim() || null,
          notice: notice.trim() || null,
          contactText: contactText.trim() || null,
          whatsappLabel: whatsappLabel.trim() || null,
          rejectionNote: rejectionNote.trim() || null,
          reviewsEnabled,
          afaEnabled,
          afaPriceGHS: afaPriceGHS.trim() === "" ? null : Number(afaPriceGHS),
          products: productsPayload,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(d?.error || "Failed to save storefront", "error");
        return;
      }
      if (d?.storefront) hydrate(d.storefront);
      toast("Storefront updated successfully!", "success");
      onSaved();
      onClose();
    } catch {
      toast("Network error saving storefront", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSyncProducts = async () => {
    if (!detail) return;
    setSyncing(true);
    try {
      const res = await fetch(`/api/admin/storefronts/${detail.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ syncProducts: true }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(d?.error || "Failed to sync packages", "error");
        return;
      }
      if (d?.storefront) hydrate(d.storefront);
      toast("Store packages synced!", "success");
    } catch {
      toast("Network error syncing packages", "error");
    } finally {
      setSyncing(false);
    }
  };

  const networks = Array.from(
    new Set((detail?.products || []).map((p) => p.dataPackage.network))
  );
  const filteredProducts = (detail?.products || []).filter((p) =>
    pkgFilter === "ALL" ? true : p.dataPackage.network === pkgFilter
  );

  const inputCls =
    "h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white";
  const labelCls = "block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-xs"
      onClick={() => !saving && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {detail ? `Edit Storefront: ${detail.name}` : "Edit Storefront"}
            </h3>
            {detail && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Owner: {detail.user.name} ({detail.user.email}) · {detail._count.orders} orders
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-200 px-5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTab("details")}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
              tab === "details"
                ? "border-violet-600 text-violet-600 dark:border-violet-400 dark:text-violet-400"
                : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400"
            }`}
          >
            <Store className="h-3.5 w-3.5" />
            Store Details
          </button>
          <button
            type="button"
            onClick={() => setTab("packages")}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
              tab === "packages"
                ? "border-violet-600 text-violet-600 dark:border-violet-400 dark:text-violet-400"
                : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400"
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            Prices &amp; Packages ({detail?.products.length ?? 0})
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSave} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-violet-600" />
              </div>
            ) : error ? (
              <p className="rounded-xl bg-red-50 p-4 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {error}
              </p>
            ) : tab === "details" ? (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Store Name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Store Slug ({storefrontDomain}/...)</label>
                  <input
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
                    required
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelCls}>Admin Status</label>
                  <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
                    <option value="ENABLED">ENABLED</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                    <option value="PENDING">PENDING</option>
                    <option value="REJECTED">REJECTED</option>
                    <option value="NOT_ENABLED">NOT_ENABLED (Revoked)</option>
                  </select>
                </div>
                <div className="flex items-end gap-4 pb-1.5">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    Open (not paused)
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reviewsEnabled}
                      onChange={(e) => setReviewsEnabled(e.target.checked)}
                      className="rounded border-slate-300 text-violet-600"
                    />
                    Reviews ON
                  </label>
                </div>
                <div>
                  <label className={labelCls}>Phone Number</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="024..." />
                </div>
                <div>
                  <label className={labelCls}>WhatsApp Number</label>
                  <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} className={inputCls} placeholder="024..." />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>WhatsApp Group Link</label>
                  <input
                    value={whatsappGroupLink}
                    onChange={(e) => setWhatsappGroupLink(e.target.value)}
                    className={inputCls}
                    placeholder="https://chat.whatsapp.com/..."
                  />
                </div>
                <div>
                  <label className={labelCls}>Store Email</label>
                  <input value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Location</label>
                  <input value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>WhatsApp Button Label</label>
                  <input value={whatsappLabel} onChange={(e) => setWhatsappLabel(e.target.value)} className={inputCls} placeholder="Need help?" />
                </div>
                <div>
                  <label className={labelCls}>Contact Widget Text</label>
                  <input value={contactText} onChange={(e) => setContactText(e.target.value)} className={inputCls} placeholder="Chat with us on WhatsApp" />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Description</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Notice / Announcement Banner</label>
                  <input value={notice} onChange={(e) => setNotice(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer mt-2">
                    <input
                      type="checkbox"
                      checked={afaEnabled}
                      onChange={(e) => setAfaEnabled(e.target.checked)}
                      className="rounded border-slate-300 text-violet-600"
                    />
                    AFA Registration Enabled
                  </label>
                </div>
                <div>
                  <label className={labelCls}>AFA Selling Price (GHS)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={afaPriceGHS}
                    onChange={(e) => setAfaPriceGHS(e.target.value)}
                    className={inputCls}
                    placeholder="e.g. 25.00"
                  />
                </div>
                {status === "REJECTED" && (
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Rejection Note</label>
                    <input value={rejectionNote} onChange={(e) => setRejectionNote(e.target.value)} className={inputCls} />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPkgFilter("ALL")}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        pkgFilter === "ALL"
                          ? "bg-violet-600 text-white"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      All
                    </button>
                    {networks.map((net) => (
                      <button
                        key={net}
                        type="button"
                        onClick={() => setPkgFilter(net)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                          pkgFilter === net
                            ? "bg-violet-600 text-white"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {net}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={handleSyncProducts}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
                    Sync Missing Packages
                  </button>
                </div>

                {/* Quick Bulk Markup Bar */}
                {filteredProducts.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200/70 bg-violet-50/50 px-3 py-2 dark:border-violet-800/60 dark:bg-violet-950/25">
                    <span className="text-[11px] font-semibold text-violet-900 dark:text-violet-200">
                      Bulk markup on top of owner&apos;s wholesale cost ({pkgFilter === "ALL" ? "all networks" : pkgFilter}):
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">+ GHS</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={bulkMarkup}
                        onChange={(e) => setBulkMarkup(e.target.value)}
                        placeholder="e.g. 2.00"
                        className="h-7 w-20 rounded-lg border border-violet-200 bg-white px-2 font-mono text-xs text-slate-900 outline-none focus:border-violet-500 dark:border-violet-700 dark:bg-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const add = parseFloat(bulkMarkup);
                          if (!Number.isFinite(add) || add < 0) {
                            toast("Enter a valid markup amount (0 or higher).", "error");
                            return;
                          }
                          setProductEdits((prev) => {
                            const next = { ...prev };
                            for (const p of filteredProducts) {
                              const cost = p.ownerCostGHS ?? p.dataPackage.retailPriceGHS ?? 0;
                              const cur = prev[p.id] ?? {
                                priceGHS: (p.sellingPrice / 100).toFixed(2),
                                isActive: p.isActive,
                              };
                              next[p.id] = {
                                ...cur,
                                priceGHS: (cost + add).toFixed(2),
                              };
                            }
                            return next;
                          });
                          toast(`Applied +GHS ${add.toFixed(2)} to ${filteredProducts.length} package(s) — click Save Changes to apply.`, "info");
                        }}
                        className="h-7 rounded-lg bg-violet-600 px-2.5 text-[11px] font-bold text-white hover:bg-violet-500 cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                )}

                {filteredProducts.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    No packages found. Click &quot;Sync Missing Packages&quot; to populate.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {filteredProducts.map((p) => {
                      const edit = productEdits[p.id] ?? {
                        priceGHS: (p.sellingPrice / 100).toFixed(2),
                        isActive: p.isActive,
                      };
                      const costGHS = p.ownerCostGHS ?? p.dataPackage.retailPriceGHS ?? null;
                      const sellNum = parseFloat(edit.priceGHS);
                      const margin =
                        costGHS !== null && Number.isFinite(sellNum)
                          ? Math.round((sellNum - costGHS) * 100) / 100
                          : null;
                      return (
                        <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={edit.isActive}
                              onChange={(e) =>
                                setProductEdits((prev) => ({
                                  ...prev,
                                  [p.id]: { ...edit, isActive: e.target.checked },
                                }))
                              }
                              className="rounded border-slate-300 text-emerald-600"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white truncate">
                                {p.dataPackage.name}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {p.dataPackage.network} · {p.dataPackage.gbAmount}GB
                                {costGHS !== null ? ` · Cost: GHS ${costGHS.toFixed(2)}` : ""}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {margin !== null && (
                              <span
                                className={`text-[10px] font-mono font-bold ${
                                  margin < 0
                                    ? "text-rose-600 dark:text-rose-400"
                                    : margin > 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-slate-400"
                                }`}
                              >
                                {margin >= 0 ? `+${margin.toFixed(2)}` : margin.toFixed(2)}
                              </span>
                            )}
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-slate-400">GHS</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={edit.priceGHS}
                                onChange={(e) =>
                                  setProductEdits((prev) => ({
                                    ...prev,
                                    [p.id]: { ...edit, priceGHS: e.target.value },
                                  }))
                                }
                                className="h-8 w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-slate-800">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || loading || !detail}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
