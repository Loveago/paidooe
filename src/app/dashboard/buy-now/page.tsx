"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Phone,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  WifiOff,
  CreditCard,
  Loader2,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  X,
  ShoppingCart,
  Trash2,
  Plus,
  Wallet,
} from "lucide-react";
import { useToast } from "@/components/toast";
import { MomoNameLookup } from "@/components/paystack/momo-name-lookup";
import { FreeDataRedeemButton } from "@/components/orders/free-data-redeem-modal";
import { PaymentUnavailableModal } from "@/components/billing/payment-unavailable-modal";
import { PortedNumberWarningModal } from "@/components/ported-number-warning-modal";
import { checkNetworkPrefixMismatch } from "@/lib/phone-utils";
import { useRecipientMtnCheck } from "@/components/mtn/recipient-verification-badge";
import { formatGHS } from "@/lib/types";

type Network = string;

interface DataPackage {
  id: string;
  network: string;
  name: string;
  gbAmount: number;
  description: string | null;
  price: number | null;
  retailPriceGHS: number | null;
  available?: boolean;
  unavailableReason?: string | null;
}

function normalizeNetKey(network: string): string {
  const upper = (network || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (upper === "AT_ISHARE" || upper === "AIRTELTIGO_ISHARE" || upper === "AT") {
    return "AIRTELTIGO";
  }
  if (upper === "AT_BIGTIME" || upper === "AIRTELTIGO_BIG_TIME" || upper === "AT_BIG_TIME") {
    return "AIRTELTIGO_BIGTIME";
  }
  return upper;
}

const NETWORK_TABS: Array<{ id: Network; label: string; dot: string; arrowPill: string }> = [
  {
    id: "MTN",
    label: "MTN",
    dot: "bg-[#FFCB05]",
    arrowPill: "bg-[#FFCB05] text-[#0F172A]",
  },
  {
    id: "TELECEL",
    label: "Telecel",
    dot: "bg-[#E4002B]",
    arrowPill: "bg-[#E4002B] text-white",
  },
  {
    id: "AIRTELTIGO",
    label: "AT iShare",
    dot: "bg-[#0284C7]",
    arrowPill: "bg-[#0284C7] text-white",
  },
  {
    id: "AIRTELTIGO_BIGTIME",
    label: "AT Big Time",
    dot: "bg-[#0284C7]",
    arrowPill: "bg-[#0284C7] text-white",
  },
];

function getCarrierMeta(network: string) {
  return (
    NETWORK_TABS.find((n) => n.id === network) ?? {
      id: "MTN" as Network,
      label: network,
      dot: "bg-[#4F46E5]",
      arrowPill: "bg-[#4F46E5] text-white",
    }
  );
}

function detectCarrier(phone: string): Network | null {
  const clean = phone.trim().replace(/\D/g, "");
  if (clean.length < 3) return null;
  let prefix = clean;
  if (prefix.startsWith("233")) prefix = "0" + prefix.slice(3);
  const sub = prefix.slice(0, 3);
  if (["024", "054", "055", "059", "053", "025"].includes(sub)) return "MTN";
  if (["020", "050"].includes(sub)) return "TELECEL";
  if (["027", "057", "026", "056"].includes(sub)) return "AIRTELTIGO";
  return null;
}

interface CartItem {
  id: string;
  phoneNumber: string;
  packageId: string;
  network: string;
  gbAmount: number;
  name: string;
  price: number;
}

const CART_STORAGE_KEY = "toppify_buy_now_cart_v1";

export default function BuyNowPage() {
  const { toast } = useToast();
  const [packages, setPackages] = useState<DataPackage[]>([]);
  const [networkAvailability, setNetworkAvailability] = useState<Record<string, boolean>>({});
  const [networkReasons, setNetworkReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingRef, setVerifyingRef] = useState(false);
  const [submissionEnabled, setSubmissionEnabled] = useState(true);
  const [availabilityMessage, setAvailabilityMessage] = useState<string | null>(null);
  const [pricesHidden, setPricesHidden] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState<{
    activeGateway: "paystack" | "moolre";
    feePercent: number;
    ordersEnabled: boolean;
  }>({
    activeGateway: "paystack",
    feePercent: 2,
    ordersEnabled: true,
  });

  const [selectedNetwork, setSelectedNetwork] = useState<Network>("MTN");
  const [sizeFilter, setSizeFilter] = useState<"ALL" | "MICRO" | "STANDARD" | "HEAVY">("ALL");

  // Cart state (persisted in localStorage so it survives redirects/refreshes)
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [unavailableOpen, setUnavailableOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"wallet" | "gateway">("wallet");
  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  // Modal state
  const [modalPkg, setModalPkg] = useState<DataPackage | null>(null);
  const [phone, setPhone] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [portedWarning, setPortedWarning] = useState<{
    phone: string;
    detected: string;
    selected: string;
  } | null>(null);
  const [lastSuccess, setLastSuccess] = useState<{
    reference: string;
    count: number;
    totalAmount: number;
    debtRecovered?: {
      paidAmountGHS: number;
      sfAppliedGHS: number;
      mainAppliedGHS: number;
      totalDebtRecoveredGHS: number;
      surplusCreditedGHS: number;
      remainingDebtGHS: number;
      message: string;
    } | null;
  } | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch {}

    fetch("/api/payments/config")
      .then((r) => r.json())
      .then((d) => {
        if (d && typeof d.feePercent === "number") {
          setPaymentConfig({
            activeGateway: d.activeGateway === "moolre" ? "moolre" : "paystack",
            feePercent: d.feePercent,
            ordersEnabled: d.ordersEnabled !== false,
          });
          if (d.ordersEnabled === false) {
            setPaymentMethod("wallet");
          }
        }
      })
      .catch(() => {});

    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user && typeof d.user.balance === "number") {
          setWalletBalance(d.user.balance);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {}
  }, [cart]);

  // Verify Paystack redirect callback (?reference=BUY-...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("reference") || params.get("trxref");
    if (!ref || !ref.startsWith("BUY-")) return;

    let active = true;
    setVerifyingRef(true);
    fetch(`/api/dashboard/buy-now/verify?reference=${encodeURIComponent(ref)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          toast(data?.error || "Could not verify Paystack payment", "error");
          return;
        }
        setCart([]);
        try {
          window.localStorage.removeItem(CART_STORAGE_KEY);
        } catch {}
        setLastSuccess({
          reference: data.reference,
          count: Number(data.count || 0),
          totalAmount: Number(data.totalAmount || 0),
          debtRecovered: data.debtRecovered ?? null,
        });
        if (data.debtRecovered) {
          toast(data.debtRecovered.message, "info");
        } else {
          toast(`Payment verified! ${data.count} order(s) placed.`, "success");
        }
        window.history.replaceState({}, "", "/dashboard/buy-now");
      })
      .catch(() => {
        if (active) toast("Network error verifying Paystack payment", "error");
      })
      .finally(() => {
        if (active) setVerifyingRef(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  const loadPackages = async () => {
    try {
      const res = await fetch("/api/packages", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const pkgs: DataPackage[] = data.packages || [];
        setPackages(pkgs);
        if (data.networkAvailability && typeof data.networkAvailability === "object") {
          setNetworkAvailability(data.networkAvailability);
        }
        if (data.networkReasons && typeof data.networkReasons === "object") {
          setNetworkReasons(data.networkReasons);
        }
        if (data.submissionEnabled === false) setSubmissionEnabled(false);

        // Autofill from Re-order link (?phone=...&network=...&gb=...)
        try {
          const params = new URLSearchParams(window.location.search);
          const qPhone = params.get("phone")?.trim() || "";
          const qNet = params.get("network")?.trim().toUpperCase() || "";
          const qGb = Number(params.get("gb") || "");
          if (qNet) {
            setSelectedNetwork(qNet);
          }
          if (qPhone) {
            setPhone(qPhone);
          }
          if (qNet && Number.isFinite(qGb) && qGb > 0) {
            const match = pkgs.find(
              (p) =>
                p.network.toUpperCase() === qNet &&
                Math.abs(Number(p.gbAmount) - qGb) < 0.01
            );
            if (match) {
              setModalError(null);
              setModalPkg(match);
            }
          }
        } catch {}
      }
    } catch {
      toast("Failed to load bundle catalog", "error");
    } finally {
      setLoading(false);
    }
  };

  const syncPricesSilently = async () => {
    try {
      const res = await fetch("/api/packages", { cache: "no-store" });
      if (res.status === 401) {
        window.location.replace("/api/auth/force-logout");
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      const pkgs: DataPackage[] = data.packages || [];
      setPackages(pkgs);
      if (data.networkAvailability && typeof data.networkAvailability === "object") {
        setNetworkAvailability(data.networkAvailability);
      }
      if (data.networkReasons && typeof data.networkReasons === "object") {
        setNetworkReasons(data.networkReasons);
      }
      if (typeof data.userBalance === "number") {
        setWalletBalance(data.userBalance);
      }
      if (data.pricesHidden === true) {
        setPricesHidden(true);
      } else if (data.pricesHidden === false) {
        setPricesHidden(false);
      }
      const halted = data.availability?.available === false;
      setAvailabilityMessage(
        halted
          ? data.availability?.message || "Order processing is temporarily paused."
          : null
      );
      if (typeof data.submissionEnabled === "boolean") {
        setSubmissionEnabled(data.submissionEnabled && !halted && data.pricesHidden !== true);
      }

      const byId = new Map(pkgs.map((p) => [p.id, p]));
      let changedCount = 0;
      let removedCount = 0;

      setCart((prevCart) => {
        if (prevCart.length === 0) return prevCart;
        let touched = false;
        const next: CartItem[] = [];
        for (const item of prevCart) {
          const fresh = byId.get(item.packageId);
          if (!fresh) {
            touched = true;
            removedCount++;
            continue;
          }
          const freshPrice = Math.round((fresh.price ?? fresh.retailPriceGHS ?? 0) * 100) / 100;
          if (freshPrice > 0 && Math.abs(freshPrice - item.price) >= 0.01) {
            touched = true;
            changedCount++;
            next.push({ ...item, price: freshPrice, name: fresh.name });
          } else {
            next.push(item);
          }
        }
        return touched ? next : prevCart;
      });

      setModalPkg((prev) => {
        if (!prev) return prev;
        const fresh = byId.get(prev.id);
        if (!fresh) {
          setModalError("This bundle or network is currently unavailable.");
          return null;
        }
        const oldP = Math.round((prev.price ?? prev.retailPriceGHS ?? 0) * 100) / 100;
        const newP = Math.round((fresh.price ?? fresh.retailPriceGHS ?? 0) * 100) / 100;
        if (newP > 0 && Math.abs(newP - oldP) >= 0.01) {
          toast(`Price updated: ${fresh.name} is now ${formatGHS(newP)} (was ${formatGHS(oldP)}).`, "info");
          return fresh;
        }
        return prev;
      });

      if (removedCount > 0) {
        toast(`${removedCount} item(s) were removed from your cart because the bundle or network is currently unavailable.`, "error");
      } else if (changedCount > 0) {
        toast(`${changedCount} item price(s) in your cart were updated. Please review before paying.`, "info");
      }
    } catch {
      // ignore transient background sync failures
    }
  };

  useEffect(() => {
    loadPackages();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncPricesSilently();
      }
    }, 15000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        void syncPricesSilently();
      }
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, []);

  const networkTabs = useMemo(() => {
    const baseIds = new Set(NETWORK_TABS.map((t) => t.id));
    const extras = Array.from(
      new Set(packages.map((p) => p.network).filter((n) => !baseIds.has(n)))
    ).map((n) => ({
      id: n,
      label: n,
      dot: n.toUpperCase().includes("MTN") ? "bg-[#FFCB05]" : "bg-[#4F46E5]",
      arrowPill: n.toUpperCase().includes("MTN")
        ? "bg-[#FFCB05] text-[#0F172A]"
        : "bg-[#4F46E5] text-white",
    }));
    return [...NETWORK_TABS, ...extras];
  }, [packages]);

  const filteredPackages = useMemo(() => {
    return packages
      .filter((p) => p.network === selectedNetwork)
      .filter((p) => {
        if (sizeFilter === "MICRO") return p.gbAmount <= 2;
        if (sizeFilter === "STANDARD") return p.gbAmount > 2 && p.gbAmount <= 10;
        if (sizeFilter === "HEAVY") return p.gbAmount > 10;
        return true;
      })
      .sort((a, b) => a.gbAmount - b.gbAmount);
  }, [packages, selectedNetwork, sizeFilter]);

  const isNetworkOff = (net: string) => networkAvailability[normalizeNetKey(net)] === false;
  const getOffReason = (net: string) => networkReasons[normalizeNetKey(net)]?.trim() || null;
  const getOffMessage = (net: string) => {
    const label = getCarrierMeta(net).label;
    const reason = getOffReason(net);
    return reason
      ? `${label} is currently unavailable: ${reason}.`
      : `${label} is currently turned off. Please try again later.`;
  };

  const selectedNetworkOff = isNetworkOff(selectedNetwork);
  const selectedNetworkOffReason = getOffReason(selectedNetwork);
  const disabledCartItems = useMemo(
    () => cart.filter((item) => networkAvailability[normalizeNetKey(item.network)] === false),
    [cart, networkAvailability]
  );

  const detectedCarrier = useMemo(() => detectCarrier(phone), [phone]);
  const recipientCheck = useRecipientMtnCheck(phone, modalPkg?.network, modalPkg?.gbAmount);

  const handleOpenModal = (pkg: DataPackage) => {
    if (isNetworkOff(pkg.network) || pkg.available === false) {
      toast(getOffMessage(pkg.network), "error");
      return;
    }
    setModalPkg(pkg);
    setModalError(null);
    setLastSuccess(null);
    void syncPricesSilently();
  };

  const handleCloseModal = () => {
    if (submitting) return;
    setModalPkg(null);
    setModalError(null);
  };

  const addItemToCart = (cleanPhone: string) => {
    if (!modalPkg) return;
    const cost = modalPkg.price ?? modalPkg.retailPriceGHS ?? 0;
    const item: CartItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      phoneNumber: cleanPhone,
      packageId: modalPkg.id,
      network: modalPkg.network,
      gbAmount: modalPkg.gbAmount,
      name: modalPkg.name,
      price: cost,
    };
    setCart((prev) => [...prev, item]);
    toast(`Added ${modalPkg.gbAmount} GB (${modalPkg.network}) for ${cleanPhone} to cart`, "success");
    setPhone("");
    setModalPkg(null);
    setCartOpen(true);
  };

  const handleBuyNow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalPkg) return;
    setModalError(null);

    if (isNetworkOff(modalPkg.network) || modalPkg.available === false) {
      setModalError(getOffMessage(modalPkg.network));
      return;
    }

    const cleanPhone = phone.trim().replace(/\D/g, "").slice(0, 10);
    if (!cleanPhone || cleanPhone.length !== 10 || !cleanPhone.startsWith("0")) {
      setModalError("Enter a valid 10-digit Ghanaian phone number (e.g. 0241234567).");
      return;
    }

    if (recipientCheck.blockedByLimit) {
      setModalError(
        recipientCheck.message ||
          `Unknown or unverified numbers cannot buy more than ${recipientCheck.maxGb}GB`
      );
      return;
    }

    const check = checkNetworkPrefixMismatch(cleanPhone, modalPkg.network);
    if (check.mismatch) {
      setPortedWarning({
        phone: check.normalized,
        detected: check.detectedLabel,
        selected: check.selectedLabel,
      });
      return;
    }

    addItemToCart(cleanPhone);
  };

  const handleWalletCheckout = async () => {
    if (cart.length === 0) return;
    if (disabledCartItems.length > 0) {
      toast(getOffMessage(disabledCartItems[0].network), "error");
      return;
    }
    if (walletBalance !== null && walletBalance < cartTotal) {
      toast(
        `Insufficient wallet balance. Available: ${formatGHS(walletBalance)}, Needed: ${formatGHS(cartTotal)}`,
        "error"
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orders: cart.map((item) => ({
            phoneNumber: item.phoneNumber,
            network: item.network,
            gbAmount: item.gbAmount,
            packageId: item.packageId,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data?.error || "Wallet checkout failed", "error");
        return;
      }
      const count = cart.length;
      setCart([]);
      try {
        window.localStorage.removeItem(CART_STORAGE_KEY);
      } catch {}
      setCartOpen(false);
      setLastSuccess({
        reference: data?.batch?.batchCode || `WALLET-${Date.now().toString(36).toUpperCase()}`,
        count,
        totalAmount: cartTotal,
      });
      if (walletBalance !== null) {
        setWalletBalance((b) => (b !== null ? Math.max(0, b - cartTotal) : b));
      }
      toast(`${count} order(s) placed using your Wallet!`, "success");
    } catch {
      toast("Network error placing wallet order", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaystackCheckout = async () => {
    if (cart.length === 0) return;
    if (disabledCartItems.length > 0) {
      toast(getOffMessage(disabledCartItems[0].network), "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/dashboard/buy-now/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((c) => ({
            phoneNumber: c.phoneNumber,
            packageId: c.packageId,
            expectedPrice: c.price,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data?.code === "PRICE_CHANGED") {
        await syncPricesSilently();
        toast(data?.error || "Prices have changed. Your cart has been updated — please review and try again.", "info");
        setSubmitting(false);
        return;
      }
      if (!res.ok || !data?.authorizationUrl) {
        toast(data?.error || "Could not start Paystack checkout", "error");
        setSubmitting(false);
        return;
      }
      window.location.href = data.authorizationUrl;
    } catch {
      toast("Network error starting Paystack checkout", "error");
      setSubmitting(false);
    }
  };

  const cartTotal = useMemo(
    () => Math.round(cart.reduce((sum, item) => sum + item.price, 0) * 100) / 100,
    [cart]
  );
  const cartFeeAmount = useMemo(
    () => Math.round(cartTotal * (paymentConfig.feePercent / 100) * 100) / 100,
    [cartTotal, paymentConfig.feePercent]
  );
  const cartPayableTotal = useMemo(
    () => Math.round((cartTotal + cartFeeAmount) * 100) / 100,
    [cartTotal, cartFeeAmount]
  );
  const gatewayName = paymentConfig.activeGateway === "moolre" ? "Moolre" : "Paystack";
  const modalPrice = modalPkg ? modalPkg.price ?? modalPkg.retailPriceGHS ?? 0 : 0;
  const modalMeta = modalPkg ? getCarrierMeta(modalPkg.network) : getCarrierMeta(selectedNetwork);

  return (
    <div className="space-y-5">
      {/* ── BACK TO BULK PURCHASES LINK ───────────────────────────────────── */}
      <Link
        href="/dashboard/send"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F46E5] hover:text-[#4338CA] dark:text-[#818CF8] dark:hover:text-[#A5B4FC] transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Bulk Purchases</span>
      </Link>

      {/* ── CLEAN HEADER BAR ───────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-4 sm:p-5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Buy Data Bundle
          </h1>
          <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
            Add bundles to your cart and pay securely via <strong>{gatewayName}</strong> (not deducted from your main wallet).
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <FreeDataRedeemButton />
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] px-4 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <ShoppingCart className="h-4 w-4" />
            <span>Cart ({cart.length})</span>
            {cart.length > 0 && (
              <span className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[11px]">
                {formatGHS(cartPayableTotal)}
              </span>
            )}
          </button>
        </div>
      </div>

      {verifyingRef && (
        <div className="flex items-center gap-2.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-xs font-medium text-indigo-700 dark:text-indigo-300">
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>Verifying your Paystack payment and placing your order(s)...</span>
        </div>
      )}

      {/* Submission Disabled Banner */}
      {!submissionEnabled && (
        <div className="flex items-center gap-3 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/10 px-4 py-3 text-xs font-medium text-[#DC2626] dark:text-[#EF4444]">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            {pricesHidden
              ? "Bundle pricing is temporarily paused by administrator. Please check back shortly."
              : availabilityMessage ||
                "Order placement is currently paused by administrator. Please check back shortly."}
          </span>
        </div>
      )}

      {/* Last Successful Order / Debt Recovery Banner */}
      {lastSuccess && lastSuccess.debtRecovered ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div className="space-y-1">
              <p className="font-bold">Order Cancelled — Outstanding Balance Recovered</p>
              <p>{lastSuccess.debtRecovered.message}</p>
              <p className="font-mono text-[11px] opacity-80">
                Ref: {lastSuccess.reference} · Paid: {formatGHS(lastSuccess.debtRecovered.paidAmountGHS)} · Applied to debt: {formatGHS(lastSuccess.debtRecovered.totalDebtRecoveredGHS)}
                {lastSuccess.debtRecovered.surplusCreditedGHS > 0
                  ? ` · Credited to Main Wallet: ${formatGHS(lastSuccess.debtRecovered.surplusCreditedGHS)}`
                  : ` · Remaining debt: ${formatGHS(lastSuccess.debtRecovered.remainingDebtGHS)}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLastSuccess(null)}
            className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : lastSuccess ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#15803D]/30 bg-[#15803D]/10 px-4 py-3 text-xs text-[#15803D] dark:border-[#22C55E]/30 dark:text-[#22C55E]">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Payment confirmed! Placed <strong>{lastSuccess.count}</strong> order(s) for{" "}
              <strong className="font-mono">{formatGHS(lastSuccess.totalAmount)}</strong>. Reference:{" "}
              <strong className="font-mono">{lastSuccess.reference}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLastSuccess(null)}
            className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* ── NETWORK TABS & SIZE FILTERS ────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Carrier Tabs */}
        <div className="inline-flex flex-wrap items-center gap-2">
          {networkTabs.map((net) => {
            const active = selectedNetwork === net.id;
            const off = isNetworkOff(net.id);
            const count = packages.filter((p) => p.network === net.id).length;
            return (
              <button
                key={net.id}
                type="button"
                onClick={() => setSelectedNetwork(net.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? off
                      ? "border-amber-500 bg-amber-600 text-white dark:border-amber-500 dark:bg-amber-600"
                      : "border-[#4F46E5] bg-[#4F46E5] text-white dark:border-[#6366F1] dark:bg-[#6366F1]"
                    : off
                      ? "border-amber-300/80 bg-amber-50/70 text-amber-800 hover:bg-amber-100/70 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
                      : "border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F1F5F9] dark:border-[#252B3B] dark:bg-[#11141D] dark:text-[#F8FAFC] dark:hover:bg-[#1A1F2C]"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${off ? "bg-amber-500" : net.dot}`} />
                <span>{net.label}</span>
                {off ? (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-amber-200/80 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200"
                    }`}
                  >
                    Off
                  </span>
                ) : (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-mono ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-[#F1F5F9] text-[#475569] dark:bg-[#1A1F2C] dark:text-[#94A3B8]"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Size Filter Pills */}
        <div className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-1 self-start sm:self-auto">
          {(
            [
              { id: "ALL", label: "All" },
              { id: "MICRO", label: "1–2 GB" },
              { id: "STANDARD", label: "3–10 GB" },
              { id: "HEAVY", label: "12+ GB" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSizeFilter(f.id)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                sizeFilter === f.id
                  ? "bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0F172A]"
                  : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Selected Network Disabled Banner */}
      {!loading && selectedNetworkOff && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300/80 bg-amber-50 px-4 py-3.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <WifiOff className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div className="space-y-0.5">
            <p className="font-bold">
              {getCarrierMeta(selectedNetwork).label} is currently unavailable
            </p>
            <p>
              {selectedNetworkOffReason
                ? `Reason: ${selectedNetworkOffReason}`
                : "This network has been temporarily turned off by the administrator. Please try again later."}
            </p>
          </div>
        </div>
      )}

      {/* ── FULL-CLICK COMPACT BUNDLE TILES (STOREFRONT FLOW) ──────────────── */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-[#4F46E5] dark:text-[#6366F1]" />
        </div>
      ) : filteredPackages.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] p-10 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
          {selectedNetworkOff
            ? getOffMessage(selectedNetwork)
            : "No packages available for this selection. Try another network or size filter."}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {filteredPackages.map((pkg) => {
            const meta = getCarrierMeta(pkg.network);
            const price = pkg.price ?? pkg.retailPriceGHS ?? 0;
            const pkgDisabled = !submissionEnabled || selectedNetworkOff || pkg.available === false;

            return (
              <button
                key={pkg.id}
                type="button"
                disabled={pkgDisabled}
                onClick={() => handleOpenModal(pkg)}
                className="group flex flex-col justify-between rounded-xl bg-white dark:bg-[#11141D] border border-[#E2E8F0] dark:border-[#252B3B] p-3.5 text-left transition-all hover:border-[#4F46E5]/50 dark:hover:border-[#6366F1]/60 hover:bg-[#F8FAFC] dark:hover:bg-[#1A1F2C] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {/* Top Row: Validity + Status Dot */}
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8] truncate">
                    {pkgDisabled && (selectedNetworkOff || pkg.available === false)
                      ? "Unavailable"
                      : pkg.description || "Non-Expiry"}
                  </span>
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      selectedNetworkOff || pkg.available === false
                        ? "bg-amber-500"
                        : "bg-[#15803D] dark:bg-[#22C55E]"
                    }`}
                  />
                </div>

                {/* Center: Bold Centered GB Size */}
                <div className="my-4 text-center">
                  <span className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                    {pkg.gbAmount}
                  </span>
                  <span className="ml-0.5 text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    GB
                  </span>
                </div>

                {/* Bottom Row: Price + Circular Arrow CTA */}
                <div className="flex items-center justify-between gap-2 w-full pt-2.5 border-t border-[#E2E8F0]/80 dark:border-[#252B3B]">
                  <span className="text-sm sm:text-base font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    ₵{price.toFixed(2)}
                  </span>
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-transform group-hover:translate-x-0.5 ${meta.arrowPill}`}
                  >
                    <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* ── CHECKOUT POP-UP MODAL ──────────────────────────────────────────── */}
      {modalPkg && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
          onClick={handleCloseModal}
        >
          <div
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] dark:border-[#252B3B]">
              <div className="flex items-center gap-2.5">
                <span className={`h-2.5 w-2.5 rounded-full ${modalMeta.dot}`} />
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {modalMeta.label} · {modalPkg.gbAmount} GB
                  </h2>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    {modalPkg.description || "Non-Expiry"} · Pay via Paystack
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1A1F2C]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleBuyNow} className="p-5 space-y-4">
              {/* Recipient Phone */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    Recipient Phone Number
                  </label>
                  {detectedCarrier && (
                    <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[#F1F5F9] text-[#0F172A] dark:bg-[#1A1F2C] dark:text-[#F8FAFC]">
                      Detected: {detectedCarrier}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#475569] dark:text-[#94A3B8]" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoFocus
                    placeholder="0241234567"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (modalError) setModalError(null);
                    }}
                    className={`w-full h-11 rounded-lg border bg-[#F8FAFC] dark:bg-[#090B10] pl-9 pr-3 text-sm font-mono text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#475569]/50 dark:placeholder:text-[#94A3B8]/50 focus:outline-none transition-colors ${
                      recipientCheck.borderClass ||
                      "border-[#E2E8F0] dark:border-[#252B3B] focus:border-[#4F46E5] dark:focus:border-[#6366F1]"
                    }`}
                  />
                </div>
                {recipientCheck.message && (
                  <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    {recipientCheck.message}
                  </p>
                )}
                {!recipientCheck.message && recipientCheck.verificationEnabled && recipientCheck.status && (
                  <p
                    className={`text-[11px] font-semibold ${
                      recipientCheck.status === "verified"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : recipientCheck.status === "unverified"
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {recipientCheck.status === "verified"
                      ? "Verified MTN number — eligible for all bundle sizes."
                      : recipientCheck.status === "unverified"
                        ? `Unverified number — allowed up to ${recipientCheck.maxGb}GB.`
                        : `Unknown — allowed up to ${recipientCheck.maxGb}GB.`}
                  </p>
                )}
                {detectedCarrier &&
                  detectedCarrier !== modalPkg.network &&
                  !(
                    detectedCarrier === "AIRTELTIGO" &&
                    [
                      "AIRTELTIGO_BIGTIME",
                      "AIRTELTIGO_BIG_TIME",
                      "AT_BIGTIME",
                      "AT_BIG_TIME",
                      "AT BIG TIME",
                      "BIGTIME",
                    ].includes(modalPkg.network.toUpperCase())
                  ) && (
                  <p className="text-[11px] text-[#D97706] dark:text-[#F59E0B]">
                    Prefix looks like {detectedCarrier}, but you selected {modalMeta.label} (ok if ported).
                  </p>
                )}
                <MomoNameLookup phone={phone} network={modalPkg.network} />
              </div>

              {/* Price Summary */}
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#475569] dark:text-[#94A3B8]">Bundle Price</span>
                  <span className="font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatGHS(modalPrice)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#475569] dark:text-[#94A3B8]">Payment Method</span>
                  <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">
                    Paystack Checkout
                  </span>
                </div>
              </div>

              {/* Inline Error */}
              {modalError && (
                <div className="flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/10 px-3 py-2.5 text-xs text-[#DC2626] dark:text-[#EF4444]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              {/* Actions */}
              <button
                type="submit"
                disabled={!submissionEnabled || recipientCheck.blockedByLimit || isNetworkOff(modalPkg.network) || modalPkg.available === false}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] text-xs font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add to Cart ({formatGHS(modalPrice)})</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── PAYSTACK CART DRAWER ───────────────────────────────────────────── */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-end bg-black/60 backdrop-blur-xs"
          onClick={() => !submitting && setCartOpen(false)}
        >
          <div
            className="w-full sm:max-w-md h-[85vh] sm:h-full bg-white dark:bg-[#11141D] border-l border-[#E2E8F0] dark:border-[#252B3B] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] dark:border-[#252B3B]">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-[#4F46E5] dark:text-[#818CF8]" />
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Buy Now Cart ({cart.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#94A3B8] dark:hover:bg-[#1A1F2C]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {cart.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Your cart is empty. Tap any bundle to add it here.
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#090B10] p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {item.network} · {item.gbAmount} GB
                      </p>
                      <p className="font-mono text-[#475569] dark:text-[#94A3B8]">{item.phoneNumber}</p>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC]">
                        {formatGHS(item.price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((x) => x.id !== item.id))}
                        className="rounded p-1 text-rose-500 hover:bg-rose-500/10"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-4 border-t border-[#E2E8F0] dark:border-[#252B3B] space-y-3">
                {/* Payment Method Switcher: Wallet vs Paystack/Moolre */}
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Payment Method
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("wallet")}
                      className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                        paymentMethod === "wallet"
                          ? "border-indigo-600 bg-indigo-50/70 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                          : "border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#1A1F2C] text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                        <Wallet className="h-3.5 w-3.5" /> Wallet
                      </span>
                      <span className="text-[10px] font-mono opacity-80">
                        {walletBalance !== null ? formatGHS(walletBalance) : "0% fee"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("gateway")}
                      className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                        paymentMethod === "gateway"
                          ? "border-indigo-600 bg-indigo-50/70 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                          : "border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#1A1F2C] text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                        <CreditCard className="h-3.5 w-3.5" /> {gatewayName}
                      </span>
                      <span className="text-[10px] font-mono opacity-80">
                        {paymentConfig.ordersEnabled
                          ? paymentConfig.feePercent > 0
                            ? `+${paymentConfig.feePercent}% fee`
                            : "Online MoMo"
                          : "Disabled"}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#252B3B] bg-[#F8FAFC] dark:bg-[#1A1F2C] p-3 text-xs">
                  <div className="flex items-center justify-between text-[#475569] dark:text-[#94A3B8]">
                    <span>Subtotal</span>
                    <span className="font-mono">{formatGHS(cartTotal)}</span>
                  </div>
                  {paymentMethod === "gateway" && paymentConfig.feePercent > 0 && (
                    <div className="flex items-center justify-between text-[#475569] dark:text-[#94A3B8]">
                      <span>{gatewayName} fee ({paymentConfig.feePercent}%)</span>
                      <span className="font-mono">{formatGHS(cartFeeAmount)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#E2E8F0] dark:border-[#252B3B] text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    <span>Total Payable</span>
                    <span className="font-mono">
                      {formatGHS(paymentMethod === "wallet" ? cartTotal : cartPayableTotal)}
                    </span>
                  </div>
                </div>

                {paymentMethod === "gateway" && !paymentConfig.ordersEnabled && (
                  <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    Online order payments are currently disabled. Switch to <strong>Wallet</strong> or{" "}
                    <button
                      type="button"
                      onClick={() => setUnavailableOpen(true)}
                      className="underline font-bold cursor-pointer"
                    >
                      get help
                    </button>
                    .
                  </p>
                )}

                {paymentMethod === "wallet" && walletBalance !== null && walletBalance < cartTotal && (
                  <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                    Insufficient wallet balance ({formatGHS(walletBalance)}). Top up or switch to <strong>{gatewayName}</strong>.
                  </p>
                )}

                {disabledCartItems.length > 0 && (
                  <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] font-medium text-red-700 dark:text-red-300">
                    {getOffMessage(disabledCartItems[0].network)} Remove unavailable item(s) to continue.
                  </p>
                )}

                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {paymentMethod === "wallet"
                    ? "Paid instantly from your Main Wallet with 0% gateway fee."
                    : `Paid directly via ${gatewayName}. Your payment reference and order reference will match for tracking.`}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setCart([])}
                    className="h-11 px-3 rounded-lg border border-rose-300 dark:border-rose-700/70 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={submitting || !submissionEnabled || disabledCartItems.length > 0}
                    onClick={() => {
                      if (paymentMethod === "wallet") {
                        handleWalletCheckout();
                        return;
                      }
                      if (!paymentConfig.ordersEnabled) {
                        setUnavailableOpen(true);
                        return;
                      }
                      handlePaystackCheckout();
                    }}
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] text-xs font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>
                          {paymentMethod === "wallet"
                            ? "Placing Order..."
                            : `Redirecting to ${gatewayName}...`}
                        </span>
                      </>
                    ) : paymentMethod === "wallet" ? (
                      <>
                        <Wallet className="h-4 w-4" />
                        <span>Pay {formatGHS(cartTotal)} with Wallet</span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="h-4 w-4" />
                        <span>Pay {formatGHS(cartPayableTotal)} with {gatewayName}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <PortedNumberWarningModal
        open={!!portedWarning}
        phoneNumber={portedWarning?.phone ?? ""}
        detectedNetwork={portedWarning?.detected ?? ""}
        selectedNetwork={portedWarning?.selected ?? ""}
        onCancel={() => setPortedWarning(null)}
        onConfirmPorted={() => {
          const target = portedWarning?.phone;
          setPortedWarning(null);
          if (target) addItemToCart(target);
        }}
      />
      <PaymentUnavailableModal
        open={unavailableOpen}
        onClose={() => setUnavailableOpen(false)}
        gatewayName={gatewayName}
        headerTitle="Order Payment Unavailable"
        title={`${gatewayName} Payment Unavailable`}
        message={`${gatewayName} order payment is currently disabled. Please contact the administrator for order payment assistance.`}
      />
    </div>
  );
}
