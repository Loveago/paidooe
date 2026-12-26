"use client";

import * as React from "react";
import Link from "next/link";
import { useToast } from "@/components/toast";
import { QueueList, SendSummary, type Line } from "@/components/send/queue-list";
import { NETWORKS, formatGHS, type NetworkProvider } from "@/lib/types";
import {
  NETWORK_LABELS,
  parseOrderLine,
  parseOrderLineDetailed,
  normalizeTextNumbers,
  splitOrderLines,
  isHeaderLine,
} from "@/lib/order-parse";
import { isMtnPrefix, detectNetworkNameByPrefix } from "@/lib/phone-utils";
import { cn } from "@/lib/utils";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { LiveDeliverySpeedCard } from "@/components/send/live-delivery-speed-card";
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  FileSpreadsheet,
  FileUp,
  Loader2,
  Send,
  ShieldAlert,
  Trash2,
  UploadCloud,
  Wallet,
  CheckCircle2,
  Zap,
  Sparkles,
  Radio,
  ArrowUpRight,
  Info,
  Layers,
  HelpCircle,
  Tag,
} from "lucide-react";

interface Pkg {
  id: string;
  network: string;
  name: string;
  gbAmount: number;
  price: number | null;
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

interface PortedNumberItem {
  phoneNumber: string;
  detectedNetwork: string;
  gbAmount: number;
}

const DRAFT_STORAGE_KEY = "bundle_portal_send_orders_draft_v1";

function extractGhanaPhoneFromLine(rawLine: string): string | null {
  const match = rawLine.match(/(?:\+?233|0)[\s-]*([235]\d)[\s-]*(\d{3})[\s-]*(\d{4})/);
  if (!match) return null;
  return `0${match[1]}${match[2]}${match[3]}`;
}

export default function SendOrderPage() {
  const { toast } = useToast();
  const [packages, setPackages] = React.useState<Pkg[]>([]);
  const [networkAvailability, setNetworkAvailability] = React.useState<Record<string, boolean>>({});
  const [networkReasons, setNetworkReasons] = React.useState<Record<string, string>>({});
  const [submissionEnabled, setSubmissionEnabled] = React.useState(true);
  const [loading, setLoading] = React.useState(true);
  const [network, setNetwork] = React.useState<NetworkProvider>("MTN");
  const [tab, setTab] = React.useState<"paste" | "upload">("paste");
  const [bulkText, setBulkText] = React.useState("");
  const [skippedDetails, setSkippedDetails] = React.useState<
    Array<{ lineNumber: number; text: string; reason: string }>
  >([]);
  const backdropRef = React.useRef<HTMLDivElement | null>(null);
  const [mtnVerificationEnabled, setMtnVerificationEnabled] = React.useState<boolean | null>(null);
  const [liveVerifyMap, setLiveVerifyMap] = React.useState<Record<string, "verified" | "unverified" | "unknown">>({});
  const [liveVerifyChecking, setLiveVerifyChecking] = React.useState(false);
  const liveVerifyCacheRef = React.useRef<Record<string, "verified" | "unverified" | "unknown">>({});
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);
  const [lines, setLines] = React.useState<Line[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [dispatchProgress, setDispatchProgress] = React.useState<number | null>(null);
  const [dispatchLabel, setDispatchLabel] = React.useState("");
  const [parsingQueue, setParsingQueue] = React.useState(false);
  const [result, setResult] = React.useState<string | null>(null);
  const [userBalance, setUserBalance] = React.useState<number | null>(null);
  const [draftLoaded, setDraftLoaded] = React.useState(false);
  const [copiedBulkText, setCopiedBulkText] = React.useState(false);
  const [copiedFromModal, setCopiedFromModal] = React.useState(false);
  const [showPricesModal, setShowPricesModal] = React.useState(false);

  // Insufficient balance dialog state
  const [insufficientBalanceModal, setInsufficientBalanceModal] = React.useState<{
    needed: number;
    balance: number;
    deficit: number;
    orders: Line[];
    message?: string;
  } | null>(null);

  const fileRef = React.useRef<HTMLInputElement>(null);

  // State for confirming unverified MTN numbers
  const [pendingUnverified, setPendingUnverified] = React.useState<{
    toAdd: Line[];
    unverifiedNumbers: string[];
    knownUnverifiedNumbers?: string[];
    unknownNumbers?: string[];
    verifiedItems: Line[];
    verificationEnabled: boolean;
    allowUnverifiedSmallGb: boolean;
    allowUnverifiedMaxGb: number;
    rawText: string | null;
    mode: "add" | "submit";
  } | null>(null);

  // State for confirming ported numbers
  const [pendingPorted, setPendingPorted] = React.useState<{
    toAdd: Line[];
    portedItems: PortedNumberItem[];
    nonPortedItems: Line[];
    rawText: string | null;
  } | null>(null);

  const fetchBalance = React.useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const d = await res.json();
        if (d.user && typeof d.user.balance === "number") {
          setUserBalance(d.user.balance);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  React.useEffect(() => {
    const onBalanceUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<{ balance?: number }>;
      if (customEvent.detail && typeof customEvent.detail.balance === "number") {
        setUserBalance(customEvent.detail.balance);
      } else {
        void fetchBalance();
      }
    };
    window.addEventListener("balance-update", onBalanceUpdate);
    return () => {
      window.removeEventListener("balance-update", onBalanceUpdate);
    };
  }, [fetchBalance]);

  React.useEffect(() => {
    fetch("/api/packages")
      .then((r) => r.json())
      .then((d) => {
        setPackages(d.packages ?? []);
        if (d.networkAvailability && typeof d.networkAvailability === "object") {
          setNetworkAvailability(d.networkAvailability);
        }
        if (d.networkReasons && typeof d.networkReasons === "object") {
          setNetworkReasons(d.networkReasons);
        }
        if (d.submissionEnabled !== undefined) {
          setSubmissionEnabled(d.submissionEnabled);
        }
        if (typeof d.userBalance === "number") {
          setUserBalance(d.userBalance);
        }
      })
      .catch(() => toast("Failed to load packages", "error"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load MTN verification status once on mount (DB-only flag)
  React.useEffect(() => {
    fetch("/api/mtn-verification/check-local")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.verificationEnabled === "boolean") {
          setMtnVerificationEnabled(d.verificationEnabled);
        } else {
          setMtnVerificationEnabled(false);
        }
      })
      .catch(() => setMtnVerificationEnabled(false));
  }, []);

  const isNetworkOff = React.useCallback(
    (net: string) => networkAvailability[normalizeNetKey(net)] === false,
    [networkAvailability]
  );

  const getOffReason = React.useCallback(
    (net: string) => networkReasons[normalizeNetKey(net)]?.trim() || null,
    [networkReasons]
  );

  const getOffMessage = React.useCallback(
    (net: string) => {
      const label = NETWORK_LABELS[net] ?? net;
      const reason = getOffReason(net);
      return reason
        ? `${label} is currently unavailable: ${reason}.`
        : `${label} is currently turned off. Please try again later.`;
    },
    [getOffReason]
  );

  // All networks visible in selector (never hide disabled networks)
  const allDisplayNetworks = React.useMemo(() => {
    const extras = Array.from(
      new Set(packages.map((p) => p.network).filter((n) => !(NETWORKS as readonly string[]).includes(n)))
    );
    return [...NETWORKS, ...extras] as string[];
  }, [packages]);

  // Compute available (enabled) networks from active packages
  const availableNetworks = React.useMemo(() => {
    if (loading) return [];
    const present = new Set(
      packages
        .filter((p) => !isNetworkOff(p.network) && (p.price == null || p.price > 0))
        .map((p) => p.network)
    );
    const ordered = NETWORKS.filter((n) => present.has(n)) as string[];
    const extras = Array.from(present).filter((n) => !(NETWORKS as readonly string[]).includes(n));
    return [...ordered, ...extras];
  }, [packages, loading, isNetworkOff]);

  // Keep user's selected network even when disabled so they can see the off banner & reason
  const activeNetwork: NetworkProvider = network;
  const activeNetworkOff = !loading && isNetworkOff(activeNetwork);
  const activeNetworkOffReason = getOffReason(activeNetwork);

  const activeNetworkPackages = React.useMemo(
    () =>
      packages
        .filter((p) => p.network === activeNetwork && p.price != null && p.price > 0)
        .sort((a, b) => a.gbAmount - b.gbAmount),
    [packages, activeNetwork]
  );

  // Live DB-only verification check as the user types MTN numbers (never calls external provider)
  React.useEffect(() => {
    if (activeNetwork !== "MTN" || !mtnVerificationEnabled || !bulkText.trim()) {
      setLiveVerifyChecking(false);
      return;
    }

    const phones = new Set<string>();
    for (const rawLine of bulkText.split(/\r?\n/)) {
      const trimmed = rawLine.trim();
      if (!trimmed || isHeaderLine(trimmed)) continue;
      const phone = extractGhanaPhoneFromLine(trimmed);
      if (phone) phones.add(phone);
    }

    const unchecked = Array.from(phones).filter((p) => !(p in liveVerifyCacheRef.current));
    if (unchecked.length === 0) {
      setLiveVerifyChecking(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLiveVerifyChecking(true);
      try {
        // Chunk in batches of 500 to respect API schema max
        for (let i = 0; i < unchecked.length; i += 500) {
          const chunk = unchecked.slice(i, i + 500);
          const res = await fetch("/api/mtn-verification/check-local", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ phoneNumbers: chunk }),
          });
          if (!res.ok || cancelled) return;
          const data = await res.json();
          if (typeof data.verificationEnabled === "boolean" && !data.verificationEnabled) {
            if (!cancelled) setMtnVerificationEnabled(false);
            return;
          }
          const updates: Record<string, "verified" | "unverified" | "unknown"> = {};
          for (const v of (data.verified ?? []) as string[]) {
            updates[v] = "verified";
          }
          for (const u of (data.unverified ?? []) as string[]) {
            updates[u] = "unverified";
          }
          for (const k of (data.unknown ?? []) as string[]) {
            updates[k] = "unknown";
          }
          liveVerifyCacheRef.current = { ...liveVerifyCacheRef.current, ...updates };
          if (!cancelled) {
            setLiveVerifyMap({ ...liveVerifyCacheRef.current });
          }
        }
      } catch {
        // ignore transient typing check errors
      } finally {
        if (!cancelled) setLiveVerifyChecking(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [bulkText, activeNetwork, mtnVerificationEnabled]);

  // Restore draft from localStorage on mount
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.bulkText) {
          setBulkText(parsed.bulkText);
          setTab("paste");
        }
        if (Array.isArray(parsed.lines) && parsed.lines.length > 0) {
          setLines(parsed.lines);
        }
        if (parsed.network && NETWORKS.includes(parsed.network as NetworkProvider)) {
          setNetwork(parsed.network as NetworkProvider);
        }
      }
    } catch {
      // ignore
    }
    setDraftLoaded(true);
  }, []);

  // Save draft to localStorage when bulkText or lines changes
  React.useEffect(() => {
    if (!draftLoaded || typeof window === "undefined") return;
    try {
      if (bulkText.trim() || lines.length > 0) {
        localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({ bulkText, lines, network: activeNetwork })
        );
      } else {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  }, [bulkText, lines, activeNetwork, draftLoaded]);

  // Identify any queued orders whose network or package has been disabled by admin
  const unavailableIndices = React.useMemo(() => {
    if (loading || packages.length === 0) return new Set<number>();
    const indices = new Set<number>();
    lines.forEach((line, idx) => {
      const isNetOff = isNetworkOff(line.network);
      const isNetActive = !isNetOff && availableNetworks.includes(line.network as NetworkProvider);
      const isPkgActive = packages.some(
        (p) => p.network === line.network && p.gbAmount === line.gbAmount && (p.price == null || p.price > 0)
      );
      if (!isNetActive || !isPkgActive) {
        indices.add(idx);
      }
    });
    return indices;
  }, [lines, availableNetworks, packages, loading, isNetworkOff]);

  const removeUnavailableLines = React.useCallback(() => {
    if (unavailableIndices.size === 0) return;
    setLines((ls) => ls.filter((_, idx) => !unavailableIndices.has(idx)));
    toast(`Removed ${unavailableIndices.size} disabled/unavailable order(s)`, "info");
  }, [unavailableIndices, toast]);

  const checkPortedAndAdd = (items: Line[], skipped = 0) => {
    // Check for non-standard MTN prefixes (potentially ported numbers)
    const portedItems: PortedNumberItem[] = [];
    for (const item of items) {
      if (item.network === "MTN" && !isMtnPrefix(item.phoneNumber)) {
        portedItems.push({
          phoneNumber: item.phoneNumber,
          detectedNetwork: detectNetworkNameByPrefix(item.phoneNumber),
          gbAmount: item.gbAmount,
        });
      }
    }

    if (portedItems.length > 0) {
      setPendingPorted({
        toAdd: items,
        portedItems,
        nonPortedItems: items.filter(
          (item) => !(item.network === "MTN" && !isMtnPrefix(item.phoneNumber))
        ),
        rawText: null,
      });
      return;
    }

    setLines((l) => [...l, ...items]);
    toast(
      `${items.length} order(s) added${skipped > 0 ? ` — ${skipped} invalid line(s) skipped` : ""}`,
      "success"
    );
  };

  const addParsed = async (parsed: Line[], skipped: number, source: string, rawText?: string) => {
    if (!parsed.length) {
      toast(
        skipped > 0
          ? `${skipped} invalid line(s) skipped`
          : `No valid orders found in ${source}`,
        "error"
      );
      return;
    }
    setParsingQueue(true);
    try {

    // 1. Deduplicate within the newly parsed items (keep first occurrence)
    const seenNew = new Set<string>();
    const uniqueFromInput: Line[] = [];
    let duplicatesInInput = 0;
    for (const p of parsed) {
      if (seenNew.has(p.phoneNumber)) {
        duplicatesInInput++;
      } else {
        seenNew.add(p.phoneNumber);
        uniqueFromInput.push(p);
      }
    }

    // 2. Deduplicate against existing queue
    const existingPhones = new Set(lines.map((l) => l.phoneNumber));
    const toAdd: Line[] = [];
    let duplicatesAgainstQueue = 0;
    for (const p of uniqueFromInput) {
      if (existingPhones.has(p.phoneNumber)) {
        duplicatesAgainstQueue++;
      } else {
        toAdd.push(p);
      }
    }

    const totalDuplicates = duplicatesInInput + duplicatesAgainstQueue;
    if (totalDuplicates > 0) {
      toast(
        `${totalDuplicates} duplicate number(s) removed — only 1 order per number is allowed`,
        "info"
      );
    }

    if (!toAdd.length) {
      if (totalDuplicates > 0) {
        toast("All entered numbers are already in the queue", "error");
      }
      return;
    }

    // 3. Check for unverified MTN numbers
    const mtnItems = toAdd.filter((item) => item.network === "MTN");
    if (mtnItems.length > 0) {
      try {
        const checkRes = await fetch("/api/mtn-verification/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phoneNumbers: mtnItems.map((item) => item.phoneNumber) }),
        });
        if (checkRes.ok) {
          const checkData = await checkRes.json();
          const unverifiedList: string[] = checkData.unverifiedNumbers ?? [];
          if (checkData.verificationEnabled && unverifiedList.length > 0) {
            const unverifiedSet = new Set(unverifiedList);
            setPendingUnverified({
              toAdd,
              unverifiedNumbers: unverifiedList,
              knownUnverifiedNumbers: checkData.knownUnverifiedNumbers ?? [],
              unknownNumbers: checkData.unknownNumbers ?? [],
              verifiedItems: toAdd.filter((item) => !unverifiedSet.has(item.phoneNumber)),
              verificationEnabled: true,
              allowUnverifiedSmallGb: Boolean(checkData.allowUnverifiedSmallGb),
              allowUnverifiedMaxGb: Number(checkData.allowUnverifiedMaxGb) || 5,
              rawText: source === "pasted text" ? (rawText ?? null) : null,
              mode: "add",
            });
            return;
          }
        } else {
          const errorData = await checkRes.json().catch(() => null);
          toast(errorData?.message || "Failed to verify MTN numbers. Please try again.", "error");
          return;
        }
      } catch {
        toast("Network error verifying MTN numbers. Please try again.", "error");
        return;
      }
    }

    checkPortedAndAdd(toAdd, skipped);
    } finally {
      setParsingQueue(false);
    }
  };

  const confirmUnverifiedAddition = (includeUnverified: boolean) => {
    if (!pendingUnverified) return;
    const mode = pendingUnverified.mode;
    const items = includeUnverified ? pendingUnverified.toAdd : pendingUnverified.verifiedItems;
    const unverifiedCount = pendingUnverified.unverifiedNumbers.length;
    setPendingUnverified(null);

    if (mode === "submit") {
      if (items.length > 0) {
        setLines(items);
        void executeOrderSubmission(items);
      } else {
        toast("No orders to send — unverified number(s) were removed", "info");
      }
    } else {
      if (items.length > 0) {
        if (!includeUnverified && unverifiedCount > 0) {
          toast(`${unverifiedCount} unverified number(s) removed`, "info");
        }
        checkPortedAndAdd(items, 0);
      } else {
        toast("No orders added — unverified number(s) were excluded", "info");
      }
    }
  };

  const [copiedUnverified, setCopiedUnverified] = React.useState(false);
  const [copiedBlocked, setCopiedBlocked] = React.useState(false);
  const [taggedMaxGb, setTaggedMaxGb] = React.useState<number>(2);
  const [taggedAllowSmallGb, setTaggedAllowSmallGb] = React.useState<boolean>(true);
  const [taggedLines, setTaggedLines] = React.useState<
    Array<{
      id: string;
      phoneNumber: string;
      gbAmount: string;
      origin: "unknown" | "unverified" | "verified";
      status: "blocked" | "unverified" | "unknown" | "verified";
    }>
  >([]);

  const computeTaggedStatus = (
    origin: "unknown" | "unverified" | "verified",
    gbRaw: string,
    allowSmall: boolean,
    maxGb: number
  ): "blocked" | "unverified" | "unknown" | "verified" => {
    if (origin === "verified") return "verified";
    const gb = parseFloat(gbRaw);
    const exceeds = !allowSmall || !Number.isFinite(gb) || gb <= 0 || gb > maxGb;
    if (exceeds) return "blocked";
    return origin === "unknown" ? "unknown" : "unverified";
  };

  const copyLineItems = async (
    items: Array<{ phoneNumber: string; gbAmount: number | string }>,
    label: string,
    kind: "blocked" | "unverified"
  ) => {
    const textToCopy = items
      .map((item) => `${item.phoneNumber} ${item.gbAmount}`.trim())
      .join("\n");
    if (!textToCopy) return;

    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(textToCopy);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = textToCopy;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      if (kind === "blocked") {
        setCopiedBlocked(true);
        setTimeout(() => setCopiedBlocked(false), 2000);
      } else {
        setCopiedUnverified(true);
        setTimeout(() => setCopiedUnverified(false), 2000);
      }
      toast(`Copied ${items.length} ${label} number(s) to clipboard`, "success");
    } catch {
      toast("Failed to copy to clipboard", "error");
    }
  };

  const syncTaggedLinesToText = (
    items: Array<{ phoneNumber: string; gbAmount: string }>
  ) => {
    setBulkText(
      items
        .map((item) => `${item.phoneNumber.trim()} ${item.gbAmount.trim()}`.trim())
        .filter(Boolean)
        .join("\n")
    );
  };

  const editBlockedNumbers = () => {
    if (!pendingUnverified) return;
    const unverifiedSet = new Set(pendingUnverified.unverifiedNumbers);
    const knownSet = new Set(pendingUnverified.knownUnverifiedNumbers ?? []);
    const unknownSet = new Set(pendingUnverified.unknownNumbers ?? []);
    const allowSmall = pendingUnverified.allowUnverifiedSmallGb;
    const maxGb = pendingUnverified.allowUnverifiedMaxGb || 2;
    setTaggedMaxGb(maxGb);
    setTaggedAllowSmallGb(allowSmall);

    type TaggedRow = {
      id: string;
      phoneNumber: string;
      gbAmount: string;
      origin: "unknown" | "unverified" | "verified";
      status: "blocked" | "unverified" | "unknown" | "verified";
    };

    const tier1UnknownBlocked: TaggedRow[] = [];
    const tier2UnverifiedBlocked: TaggedRow[] = [];
    const tier3UnverifiedAllowed: TaggedRow[] = [];
    const tier4UnknownAllowed: TaggedRow[] = [];
    const tier5Verified: TaggedRow[] = [];

    pendingUnverified.toAdd.forEach((item, idx) => {
      const id = `${item.phoneNumber}-${idx}-${Date.now()}`;
      const isFlagged = unverifiedSet.has(item.phoneNumber);
      const isKnownUnverified = knownSet.has(item.phoneNumber);
      const isUnknown = isFlagged && (unknownSet.has(item.phoneNumber) || !isKnownUnverified);
      const origin: "unknown" | "unverified" | "verified" = !isFlagged
        ? "verified"
        : isUnknown
          ? "unknown"
          : "unverified";
      const isBlocked = isFlagged && (!allowSmall || item.gbAmount > maxGb);
      const row: TaggedRow = {
        id,
        phoneNumber: item.phoneNumber,
        gbAmount: String(item.gbAmount),
        origin,
        status: isBlocked ? "blocked" : origin,
      };

      if (origin === "unknown" && isBlocked) tier1UnknownBlocked.push(row);
      else if (origin === "unverified" && isBlocked) tier2UnverifiedBlocked.push(row);
      else if (origin === "unverified" && !isBlocked) tier3UnverifiedAllowed.push(row);
      else if (origin === "unknown" && !isBlocked) tier4UnknownAllowed.push(row);
      else tier5Verified.push(row);
    });

    const sorted = [
      ...tier1UnknownBlocked,
      ...tier2UnverifiedBlocked,
      ...tier3UnverifiedAllowed,
      ...tier4UnknownAllowed,
      ...tier5Verified,
    ];
    setTaggedLines(sorted);
    setSkippedDetails([]);
    syncTaggedLinesToText(sorted);
    setPendingUnverified(null);
    setTab("paste");
    toast(
      `Sorted: ${tier1UnknownBlocked.length + tier2UnverifiedBlocked.length} blocked (top), ${tier3UnverifiedAllowed.length} unverified, ${tier4UnknownAllowed.length} unknown, ${tier5Verified.length} verified`,
      "info"
    );
  };

  const commitTaggedLines = () => {
    const blockedCount = taggedLines.filter((r) => r.status === "blocked").length;
    const allowedRows = taggedLines.filter((r) => r.status !== "blocked");

    const parsed: Line[] = [];
    const skippedList: Array<{ lineNumber: number; text: string; reason: string }> = [];
    allowedRows.forEach((row, idx) => {
      const text = `${row.phoneNumber.trim()} ${row.gbAmount.trim()}`.trim();
      if (!text) return;
      const result = parseOrderLineDetailed(text, packages, activeNetwork);
      if (result.order) parsed.push(result.order);
      else if (result.error) {
        skippedList.push({ lineNumber: idx + 1, text, reason: result.error });
      }
    });

    setTaggedLines([]);
    setSkippedDetails(skippedList);
    if (blockedCount > 0) {
      toast(
        `Removed ${blockedCount} blocked number(s); proceeding with ${parsed.length} order(s)`,
        "info"
      );
    }
    if (parsed.length === 0) {
      if (blockedCount === 0) toast("No valid orders to queue", "error");
      return;
    }
    setBulkText("");
    checkPortedAndAdd(parsed, skippedList.length);
  };

  const removeBlockedAndProceed = (allowedLines: Line[], blockedCount: number) => {
    if (!pendingUnverified) return;
    const mode = pendingUnverified.mode;
    setPendingUnverified(null);

    if (allowedLines.length === 0) {
      toast(`Removed ${blockedCount} blocked number(s) — no orders remaining`, "info");
      return;
    }

    toast(`Removed ${blockedCount} blocked number(s); proceeding with ${allowedLines.length} order(s)`, "success");
    if (mode === "submit") {
      setLines(allowedLines);
      void executeOrderSubmission(allowedLines);
    } else {
      checkPortedAndAdd(allowedLines, 0);
    }
  };

  const cancelUnverifiedAddition = () => {
    if (pendingUnverified?.rawText) {
      setBulkText(pendingUnverified.rawText);
      toast("Order addition cancelled — input restored for review", "info");
    }
    setPendingUnverified(null);
  };

  const confirmPortedAddition = (includePorted: boolean) => {
    if (!pendingPorted) return;
    const itemsToAdd = includePorted ? pendingPorted.toAdd : pendingPorted.nonPortedItems;
    if (itemsToAdd.length > 0) {
      setLines((l) => [...l, ...itemsToAdd]);
      toast(
        includePorted
          ? `${itemsToAdd.length} order(s) added (including ported numbers)`
          : `${itemsToAdd.length} order(s) added (${pendingPorted.portedItems.length} ported number(s) excluded)`,
        "success"
      );
    } else {
      toast("No orders added — ported number(s) were excluded", "info");
    }
    setPendingPorted(null);
  };

  const cancelPortedAddition = () => {
    if (pendingPorted?.rawText) {
      setBulkText(pendingPorted.rawText);
      toast("Ported order addition cancelled — input restored for review", "info");
    }
    setPendingPorted(null);
  };

  const handleText = (text: string, source: string) => {
    if (activeNetworkOff) {
      toast(getOffMessage(activeNetwork), "error");
      return;
    }
    const rawLines = splitOrderLines(text);
    const parsed: Line[] = [];
    const skippedList: Array<{ lineNumber: number; text: string; reason: string }> = [];
    rawLines.forEach((line, idx) => {
      if (isHeaderLine(line)) return;
      const result = parseOrderLineDetailed(line, packages, activeNetwork);
      if (result.order) parsed.push(result.order);
      else if (result.error) {
        skippedList.push({ lineNumber: idx + 1, text: line, reason: result.error });
      }
    });
    setSkippedDetails(skippedList);
    addParsed(parsed, skippedList.length, source, text);
    if (skippedList.length > 0) {
      const first = skippedList[0];
      toast(
        `Skipped Line ${first.lineNumber} (${first.text}): ${first.reason}${
          skippedList.length > 1 ? ` (+${skippedList.length - 1} more)` : ""
        }`,
        "error"
      );
    }
  };

  const handleFile = async (file: File) => {
    if (activeNetworkOff) {
      toast(getOffMessage(activeNetwork), "error");
      return;
    }
    setFileName(file.name);
    if (!/\.xlsx$/i.test(file.name)) {
      toast("Please upload an Excel (.xlsx) file — one row per order: number, then GB", "error");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast("File is too large — maximum 5MB", "error");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/orders/parse-excel", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error ?? "Failed to read the Excel file", "error");
        return;
      }
      const rows: string[][] = json.rows ?? [];
      const parsed: Line[] = [];
      const skippedList: Array<{ lineNumber: number; text: string; reason: string }> = [];
      rows.forEach((row, idx) => {
        const rawLine = row.join(",").trim();
        if (!rawLine) return;
        const line = normalizeTextNumbers(rawLine);
        if (isHeaderLine(line)) return;
        const result = parseOrderLineDetailed(line, packages, activeNetwork);
        if (result.order) parsed.push(result.order);
        else if (result.error) {
          skippedList.push({ lineNumber: idx + 1, text: line, reason: result.error });
        }
      });
      setSkippedDetails(skippedList);
      addParsed(parsed, skippedList.length, file.name);
      if (skippedList.length > 0) {
        const first = skippedList[0];
        toast(
          `Skipped Row ${first.lineNumber}: ${first.reason}${
            skippedList.length > 1 ? ` (+${skippedList.length - 1} more)` : ""
          }`,
          "error"
        );
      }
    } catch {
      toast("Failed to read the Excel file", "error");
    } finally {
      setUploading(false);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const total = lines.reduce((s, l) => s + (l.price ?? 0), 0);
  const totalGb = lines.reduce((s, l) => s + l.gbAmount, 0);

  const copyBulkText = async () => {
    if (!bulkText.trim()) return;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(bulkText);
      } else {
        const ta = document.createElement("textarea");
        ta.value = bulkText;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiedBulkText(true);
      toast("Pasted text copied to clipboard", "success");
      setTimeout(() => setCopiedBulkText(false), 2000);
    } catch {
      toast("Failed to copy text", "error");
    }
  };

  const loadSampleText = () => {
    const samples = [
      "0241234567 5gb",
      "0559876543, 10",
      "0507904981 - 2.5",
      "0257467983 1GB",
    ].join("\n");
    setBulkText(samples);
    toast("Sample orders inserted into text box", "info");
  };

  const copyInsufficientBalanceOrders = async () => {
    if (!insufficientBalanceModal?.orders.length) return;
    const text = insufficientBalanceModal.orders
      .map((o) => `${o.phoneNumber} ${o.gbAmount}gb`)
      .join("\n");
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiedFromModal(true);
      toast(
        `Copied ${insufficientBalanceModal.orders.length} order numbers to clipboard`,
        "success"
      );
      setTimeout(() => setCopiedFromModal(false), 2000);
    } catch {
      toast("Failed to copy numbers", "error");
    }
  };

  const executeOrderSubmission = async (ordersToSend: Line[]) => {
    if (submitting) return;
    if (!ordersToSend.length) {
      toast("Add at least one order", "error");
      return;
    }
    const offOrder = ordersToSend.find((o) => isNetworkOff(o.network));
    if (offOrder) {
      toast(getOffMessage(offOrder.network), "error");
      return;
    }
    setSubmitting(true);
    setResult(null);
    setDispatchProgress(12);
    setDispatchLabel("Validating queue…");

    const progressTimer = window.setInterval(() => {
      setDispatchProgress((prev) => {
        if (prev === null || prev >= 92) return prev;
        const next = prev < 40 ? prev + 10 : prev < 70 ? prev + 6 : prev + 2;
        if (next >= 65) setDispatchLabel(`Dispatching ${ordersToSend.length} order(s)…`);
        else if (next >= 35) setDispatchLabel("Checking recipient numbers…");
        return Math.min(92, next);
      });
    }, 250);

    const orderCost = ordersToSend.reduce((s, l) => s + (l.price ?? 0), 0);
    let succeeded = false;
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orders: ordersToSend.map(({ phoneNumber, network: n, gbAmount: gb }) => ({
            phoneNumber,
            network: n,
            gbAmount: gb,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 402 || json.error?.toLowerCase().includes("insufficient balance")) {
          const currentBal = userBalance ?? 0;
          const deficit = Math.max(0, orderCost - currentBal);
          setInsufficientBalanceModal({
            needed: orderCost,
            balance: currentBal,
            deficit: deficit > 0 ? deficit : orderCost,
            orders: ordersToSend,
            message: json.error,
          });
        } else {
          toast(json.error ?? "Failed to send orders", "error");
        }
        return;
      }
      succeeded = true;
      window.clearInterval(progressTimer);
      setDispatchProgress(100);
      setDispatchLabel("Dispatched — 100% complete!");
      setResult(`${json.count} order(s) sent — total ${formatGHS(json.total)}. Now processing.`);
      setLines([]);
      setBulkText("");
      setFileName(null);
      if (typeof window !== "undefined") {
        try {
          localStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {}
        if (typeof json.newBalance === "number") {
          setUserBalance(json.newBalance);
          window.dispatchEvent(
            new CustomEvent("balance-update", { detail: { balance: json.newBalance } })
          );
        } else {
          window.dispatchEvent(new Event("balance-update"));
        }
      }
      toast("Orders sent!", "success");
    } finally {
      window.clearInterval(progressTimer);
      setSubmitting(false);
      if (succeeded) {
        window.setTimeout(() => {
          setDispatchProgress(null);
          setDispatchLabel("");
        }, 900);
      } else {
        setDispatchProgress(null);
        setDispatchLabel("");
      }
    }
  };

  const submit = async () => {
    let ordersToSubmit = lines;
    if (!ordersToSubmit.length && tab === "paste" && bulkText.trim()) {
      if (activeNetworkOff) {
        toast(getOffMessage(activeNetwork), "error");
        return;
      }
      const rawLines = splitOrderLines(bulkText);
      const parsed: Line[] = [];
      const skippedList: Array<{ lineNumber: number; text: string; reason: string }> = [];
      rawLines.forEach((line, idx) => {
        if (isHeaderLine(line)) return;
        const result = parseOrderLineDetailed(line, packages, activeNetwork);
        if (result.order) parsed.push(result.order);
        else if (result.error) {
          skippedList.push({ lineNumber: idx + 1, text: line, reason: result.error });
        }
      });
      setSkippedDetails(skippedList);
      if (parsed.length > 0) {
        addParsed(parsed, skippedList.length, "pasted text", bulkText);
        return;
      }
    }

    if (unavailableIndices.size > 0) {
      toast(
        `Cannot dispatch: your queue contains ${unavailableIndices.size} order(s) for disabled networks or packages. Please remove them first.`,
        "error"
      );
      return;
    }

    if (!ordersToSubmit.length) {
      toast("Add at least one order", "error");
      return;
    }

    const currentTotal = ordersToSubmit.reduce((s, l) => s + (l.price ?? 0), 0);

    // Pre-check balance if known
    if (userBalance !== null && userBalance < currentTotal) {
      const deficit = Math.max(0, currentTotal - userBalance);
      setInsufficientBalanceModal({
        needed: currentTotal,
        balance: userBalance,
        deficit,
        orders: ordersToSubmit,
        message: `Insufficient balance. You need GHS ${currentTotal.toFixed(2)} but have GHS ${userBalance.toFixed(2)}.`,
      });
      return;
    }

    // Verification checks already ran during Parse & Queue — dispatch directly
    // (the server still validates authoritatively inside POST /api/orders).
    await executeOrderSubmission(ordersToSubmit);
  };

  return (
    <div className="space-y-6">
      {/* Platform Maintenance Notice */}
      {!submissionEnabled && (
        <div className="flex items-center gap-3 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300">
          <ShieldAlert className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
          <p>
            <strong>Number Submission Paused:</strong> Order submission has been temporarily turned
            off by the administrator. Please try again later.
          </p>
        </div>
      )}

      {/* Success Banner */}
      {result && (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 shadow-sm animate-in fade-in-0 duration-200">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{result}</span>
        </div>
      )}

      {/* Main Terminal Grid: Order Intake Station & Dispatch Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Order Input & Active Queue List */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">
          {/* Send Orders Card (compact 2x2 network selector + Paste/Upload toggle) */}
          <div className="overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-sm dark:border-[#252B3B] dark:bg-[#11141D]">
            {/* Card Header */}
            <div className="p-4 sm:p-5 pb-3 flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4F46E5] to-[#6366F1] text-white shadow-md shadow-[#4F46E5]/25">
                <FileUp className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                  Send Orders
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                  Upload and process order files for sending
                </p>
              </div>
            </div>

            {/* Network Selector (2x2 compact segmented grid) */}
            <div className="px-4 sm:px-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                  Network
                </span>
                <button
                  type="button"
                  onClick={() => setShowPricesModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#4F46E5]/25 dark:border-[#6366F1]/35 bg-[#4F46E5]/8 dark:bg-[#6366F1]/15 hover:bg-[#4F46E5]/15 px-3 py-1 text-[11px] font-semibold text-[#4F46E5] dark:text-[#818CF8] transition-colors cursor-pointer"
                >
                  <Tag className="h-3 w-3 shrink-0" />
                  <span>View {NETWORK_LABELS[activeNetwork] ?? activeNetwork} Prices</span>
                </button>
              </div>

              {loading ? (
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F1F5F9] dark:bg-[#1A1F2C] p-1.5">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-11 animate-pulse rounded-xl bg-white/70 dark:bg-white/5"
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F1F5F9] dark:bg-[#1A1F2C] p-1.5 border border-[#E2E8F0]/70 dark:border-[#252B3B]">
                  {allDisplayNetworks.map((n) => {
                    const isOff = isNetworkOff(n);
                    const isAvailable = !isOff && availableNetworks.includes(n);
                    const isSelected = activeNetwork === n;
                    const isMtn = n === "MTN";
                    const isTelecel = n === "TELECEL";
                    const isBigTime = n === "AIRTELTIGO_BIGTIME";

                    const activeStyle = isOff
                      ? "bg-amber-600 text-white shadow-sm"
                      : isMtn
                        ? "bg-[#FFCB05] text-slate-950 shadow-sm"
                        : isTelecel
                          ? "bg-[#E4002B] text-white shadow-sm"
                          : isBigTime
                            ? "bg-[#0284C7] text-white shadow-sm"
                            : "bg-gradient-to-r from-[#4F46E5] to-[#6366F1] text-white shadow-sm";

                    const inactiveText = isOff
                      ? "text-amber-700 dark:text-amber-300"
                      : isMtn
                        ? "text-[#B45309] dark:text-[#FBBF24]"
                        : isTelecel
                          ? "text-[#DC2626] dark:text-[#F87171]"
                          : isBigTime
                            ? "text-[#0284C7] dark:text-[#38BDF8]"
                            : "text-[#4F46E5] dark:text-[#818CF8]";

                    return (
                      <button
                        key={n}
                        type="button"
                        disabled={!submissionEnabled}
                        onClick={() => setNetwork(n as NetworkProvider)}
                        className={cn(
                          "flex h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs sm:text-sm font-bold transition-all cursor-pointer",
                          isSelected
                            ? activeStyle
                            : `${inactiveText} hover:bg-white/70 dark:hover:bg-white/5`,
                          isOff && !isSelected && "bg-amber-50/70 dark:bg-amber-500/10"
                        )}
                      >
                        <span className="truncate">{NETWORK_LABELS[n] ?? n}</span>
                        {isOff ? (
                          <span
                            className={cn(
                              "rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide shrink-0",
                              isSelected
                                ? "bg-white/20 text-white"
                                : "bg-amber-200/80 dark:bg-amber-500/25 text-amber-900 dark:text-amber-200"
                            )}
                          >
                            Off
                          </span>
                        ) : !isAvailable ? (
                          <span className="rounded-md bg-slate-200/80 dark:bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 shrink-0">
                            No Pkg
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Selected Network Disabled Banner */}
              {!loading && activeNetworkOff && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50 px-3.5 py-3 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-0.5">
                    <p className="font-bold">
                      {NETWORK_LABELS[activeNetwork] ?? activeNetwork} is currently unavailable
                    </p>
                    <p>
                      {activeNetworkOffReason
                        ? `Reason: ${activeNetworkOffReason}`
                        : "This network has been temporarily turned off by the administrator. Please try again later."}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Segmented Mode Switcher: Paste Text | Upload File */}
            <div className="px-4 sm:px-5 pt-3.5 pb-1">
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-[#F1F5F9] dark:bg-[#1A1F2C] p-1 border border-[#E2E8F0]/70 dark:border-[#252B3B]">
                <button
                  type="button"
                  onClick={() => setTab("paste")}
                  disabled={!submissionEnabled}
                  className={cn(
                    "flex h-10 items-center justify-center gap-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer",
                    tab === "paste"
                      ? "bg-white text-[#4F46E5] shadow-sm dark:bg-[#11141D] dark:text-[#818CF8]"
                      : "text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                  )}
                >
                  <ClipboardPaste className="h-4 w-4" />
                  <span>Paste Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab("upload")}
                  disabled={!submissionEnabled}
                  className={cn(
                    "flex h-10 items-center justify-center gap-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer",
                    tab === "upload"
                      ? "bg-white text-[#4F46E5] shadow-sm dark:bg-[#11141D] dark:text-[#818CF8]"
                      : "text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                  )}
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>Upload File</span>
                </button>
              </div>
            </div>

            {/* Input Station Body */}
            <div className="p-4 sm:p-5">
              {loading ? (
                <div className="py-12 text-center space-y-2">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-emerald-600" />
                  <p className="text-xs text-slate-400 font-medium">Synchronizing telecom packages…</p>
                </div>
              ) : !submissionEnabled ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  Order submission is temporarily disabled by admin.
                </div>
              ) : activeNetworkOff ? (
                <div className="py-10 text-center space-y-1.5 text-xs text-amber-800 dark:text-amber-300">
                  <p className="font-bold text-sm">
                    {NETWORK_LABELS[activeNetwork] ?? activeNetwork} Orders Temporarily Paused
                  </p>
                  <p>
                    {activeNetworkOffReason
                      ? activeNetworkOffReason
                      : "This network has been turned off by the administrator."}
                  </p>
                </div>
              ) : tab === "upload" ? (
                /* Excel Upload Area */
                <div className="space-y-4">
                  <div
                    onClick={() => !uploading && fileRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={onDrop}
                    className={cn(
                      "flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-all",
                      dragging
                        ? "border-emerald-500 bg-emerald-500/10 scale-[0.99]"
                        : "border-slate-300/80 hover:border-emerald-500 hover:bg-slate-50/50 dark:border-white/15 dark:hover:border-emerald-500/60 dark:hover:bg-white/[0.02]",
                      uploading && "pointer-events-none opacity-60"
                    )}
                  >
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 shadow-sm dark:bg-emerald-500/20 dark:text-emerald-400">
                      {uploading ? (
                        <Loader2 className="h-7 w-7 animate-spin" />
                      ) : (
                        <UploadCloud className="h-7 w-7 stroke-[1.75]" />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {uploading ? (
                          "Parsing spreadsheet orders…"
                        ) : (
                          <>
                            Drag &amp; drop your Excel workbook or{" "}
                            <span className="text-emerald-600 dark:text-emerald-400 underline underline-offset-2">
                              browse files
                            </span>
                          </>
                        )}
                      </p>
                      <p className="mt-1 text-xs text-slate-400 max-w-sm mx-auto">
                        Supported: Standard .xlsx spreadsheet up to 5MB. Column 1: Recipient Phone, Column 2: Data Volume (GB).
                      </p>
                    </div>

                    {fileName && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        <Check className="h-3.5 w-3.5" />
                        Selected: {fileName}
                      </span>
                    )}

                    <input
                      ref={fileRef}
                      type="file"
                      accept=".xlsx"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFile(f);
                        e.target.value = "";
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <a
                      href="/api/orders/template"
                      download="bundle-portal-order-template.xlsx"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 transition"
                    >
                      <Download className="h-4 w-4" />
                      <span>Download Starter Excel Template (.xlsx)</span>
                    </a>
                    <span className="text-[11px] text-slate-400">
                      Target Carrier: {NETWORK_LABELS[activeNetwork]}
                    </span>
                  </div>
                </div>
              ) : (
                /* Multi-line Paste Terminal */
                <div className="space-y-3.5">
                  {taggedLines.length > 0 && (
                    <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#252B3B] bg-slate-50/70 dark:bg-[#090B10] overflow-hidden">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#E2E8F0] dark:border-[#252B3B] bg-white dark:bg-[#11141D]">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2 py-0.5 text-rose-600 dark:text-rose-400">
                            <span className="h-2 w-2 rounded-full bg-rose-500" />
                            {taggedLines.filter((l) => l.status === "blocked").length} Blocked
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-400">
                            <span className="h-2 w-2 rounded-full bg-amber-400" />
                            {taggedLines.filter((l) => l.status === "unverified").length} Unverified
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-400">
                            <span className="h-2 w-2 rounded-full bg-amber-400" />
                            {taggedLines.filter((l) => l.status === "unknown").length} Unknown
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-400">
                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                            {taggedLines.filter((l) => l.status === "verified").length} Verified
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTaggedLines([])}
                          className="text-[11px] font-semibold text-[#4F46E5] dark:text-[#818CF8] hover:underline cursor-pointer"
                        >
                          Switch to Plain Text
                        </button>
                      </div>

                      <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E8F0]/70 dark:divide-[#252B3B]/70 font-mono text-xs">
                        {taggedLines.map((row) => {
                          const isBlocked = row.status === "blocked";
                          const isVerified = row.status === "verified";
                          const dotClass = isBlocked
                            ? "bg-rose-500"
                            : isVerified
                              ? "bg-emerald-500"
                              : "bg-amber-400";
                          const textColor = isBlocked
                            ? "text-rose-600 dark:text-rose-400"
                            : isVerified
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-amber-700 dark:text-amber-400";
                          const label =
                            row.origin === "unknown"
                              ? "unknown"
                              : row.origin === "unverified"
                                ? "unverified"
                                : "verified";
                          return (
                            <div
                              key={row.id}
                              className="flex items-center justify-between gap-2 px-3 py-2"
                            >
                              <div className={`flex flex-1 flex-wrap items-center gap-1.5 min-w-0 font-semibold ${textColor}`}>
                                <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
                                <input
                                  type="tel"
                                  value={row.phoneNumber}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setTaggedLines((prev) => {
                                      const next = prev.map((r) =>
                                        r.id === row.id ? { ...r, phoneNumber: val } : r
                                      );
                                      syncTaggedLinesToText(next);
                                      return next;
                                    });
                                  }}
                                  className="w-28 bg-transparent border-b border-transparent focus:border-current outline-none"
                                />
                                <span>-</span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={row.gbAmount}
                                  onChange={(e) => {
                                    const val = e.target.value.replace(/[^\d.]/g, "");
                                    setTaggedLines((prev) => {
                                      const next = prev.map((r) =>
                                        r.id === row.id
                                          ? {
                                              ...r,
                                              gbAmount: val,
                                              status: computeTaggedStatus(
                                                r.origin,
                                                val,
                                                taggedAllowSmallGb,
                                                taggedMaxGb
                                              ),
                                            }
                                          : r
                                      );
                                      syncTaggedLinesToText(next);
                                      return next;
                                    });
                                  }}
                                  className="w-10 text-center bg-transparent border-b border-current/40 focus:border-current outline-none"
                                />
                                <span>GB - {label}</span>
                              </div>
                              <button
                                type="button"
                                aria-label="Remove line"
                                onClick={() => {
                                  setTaggedLines((prev) => {
                                    const next = prev.filter((r) => r.id !== row.id);
                                    syncTaggedLinesToText(next);
                                    return next;
                                  });
                                }}
                                className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400 cursor-pointer shrink-0"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {taggedLines.length === 0 && (() => {
                    const rawTextareaLines = bulkText ? bulkText.split(/\r?\n/) : [];
                    const lineIssues: Array<{ lineNumber: number; text: string; reason: string }> = [];
                    const invalidLineSet = new Set<number>();
                    const lineVerifyStatuses: Array<"verified" | "unverified" | "unknown" | null> = [];
                    let liveVerifiedCount = 0;
                    let liveUnverifiedCount = 0;
                    let liveUnknownCount = 0;
                    const showLiveVerify = activeNetwork === "MTN" && Boolean(mtnVerificationEnabled);

                    rawTextareaLines.forEach((rawLine, idx) => {
                      const trimmed = rawLine.trim();
                      if (!trimmed || isHeaderLine(trimmed)) {
                        lineVerifyStatuses.push(null);
                        return;
                      }
                      const res = parseOrderLineDetailed(trimmed, packages, activeNetwork);
                      if (!res.order && res.error) {
                        invalidLineSet.add(idx);
                        lineIssues.push({ lineNumber: idx + 1, text: trimmed, reason: res.error });
                      }
                      if (showLiveVerify) {
                        const phone = extractGhanaPhoneFromLine(trimmed);
                        const status = phone ? liveVerifyMap[phone] ?? null : null;
                        lineVerifyStatuses.push(status);
                        if (status === "verified") liveVerifiedCount++;
                        else if (status === "unverified") liveUnverifiedCount++;
                        else if (status === "unknown") liveUnknownCount++;
                      } else {
                        lineVerifyStatuses.push(null);
                      }
                    });
                    const displayIssues = lineIssues.length > 0 ? lineIssues : skippedDetails;
                    const showBackdrop =
                      invalidLineSet.size > 0 ||
                      (showLiveVerify && (liveVerifiedCount > 0 || liveUnverifiedCount > 0 || liveUnknownCount > 0));

                    return (
                  <div className="space-y-2 pb-1">
                  <div className="relative rounded-2xl border border-slate-200/90 bg-slate-50/50 shadow-inner dark:border-white/10 dark:bg-white/[0.03] overflow-hidden focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-emerald-500/20 dark:focus-within:bg-[#070c14]">
                    {/* Scroll-synced backdrop: red highlight for invalid lines, clean right-aligned status pills for live MTN verification */}
                    {showBackdrop && (
                      <div
                        ref={backdropRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 overflow-hidden p-4 font-mono text-xs sm:text-sm leading-[1.6] whitespace-pre-wrap break-words text-transparent"
                      >
                        {rawTextareaLines.map((ln, idx) => {
                          const isInvalid = invalidLineSet.has(idx);
                          const vStatus = lineVerifyStatuses[idx];
                          return (
                            <div
                              key={idx}
                              className={cn(
                                "relative rounded -mx-1 px-1",
                                isInvalid && "bg-rose-500/15 dark:bg-rose-500/20",
                                !isInvalid && vStatus === "verified" && "bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]",
                                !isInvalid && vStatus === "unverified" && "bg-amber-400/[0.08] dark:bg-amber-400/[0.1]",
                                !isInvalid && vStatus === "unknown" && "bg-slate-400/[0.08] dark:bg-slate-400/[0.1]"
                              )}
                            >
                              <span>{ln || " "}</span>
                              {!isInvalid && vStatus === "verified" && (
                                <span className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 font-sans text-[10px] font-bold leading-none text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                                  <CheckCircle2 className="h-2.5 w-2.5" />
                                  Verified
                                </span>
                              )}
                              {!isInvalid && vStatus === "unverified" && (
                                <span className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 font-sans text-[10px] font-bold leading-none text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                  Unverified
                                </span>
                              )}
                              {!isInvalid && vStatus === "unknown" && (
                                <span className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-full border border-slate-300/80 bg-slate-100 px-2 py-0.5 font-sans text-[10px] font-bold leading-none text-slate-600 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-300">
                                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                                  Unknown
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <textarea
                      rows={7}
                      spellCheck={false}
                      autoCorrect="off"
                      autoCapitalize="off"
                      placeholder={
                        "0535308873 1gb\n0241234567, 5\n0507904981 10gb\n0257467983 2"
                      }
                      value={bulkText}
                      onChange={(e) => {
                        setBulkText(e.target.value);
                        if (skippedDetails.length > 0) setSkippedDetails([]);
                      }}
                      onScroll={(e) => {
                        if (backdropRef.current) {
                          backdropRef.current.scrollTop = e.currentTarget.scrollTop;
                        }
                      }}
                      onPaste={(e) => {
                        const pasted = e.clipboardData?.getData("text");
                        if (pasted) {
                          e.preventDefault();
                          const converted = normalizeTextNumbers(pasted);
                          const target = e.currentTarget;
                          const start = target.selectionStart ?? 0;
                          const end = target.selectionEnd ?? 0;
                          const val = target.value;
                          const next = val.slice(0, start) + converted + val.slice(end);
                          setBulkText(next);
                        }
                      }}
                      onBlur={() => {
                        if (bulkText) setBulkText(normalizeTextNumbers(bulkText));
                      }}
                      className="relative z-10 w-full bg-transparent p-4 font-mono text-xs sm:text-sm leading-[1.6] text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-600"
                    />

                    {bulkText.trim() && (
                      <span className="pointer-events-none absolute bottom-3 right-3 z-20 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                        {splitOrderLines(bulkText).filter((l) => !isHeaderLine(l)).length} line(s)
                      </span>
                    )}
                  </div>

                  {/* Detailed Skipped / Invalid Line Reasons */}
                  {displayIssues.length > 0 && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50/90 p-3 pr-14 sm:pr-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold">
                          {displayIssues.length} invalid / skipped line{displayIssues.length === 1 ? "" : "s"}
                        </p>
                        {lineIssues.length === 0 && skippedDetails.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSkippedDetails([])}
                            className="text-[11px] font-semibold underline hover:opacity-80 cursor-pointer"
                          >
                            Dismiss
                          </button>
                        )}
                      </div>
                      <ul className="space-y-1 max-h-36 overflow-y-auto pr-1">
                        {displayIssues.map((item, i) => (
                          <li key={i} className="font-mono text-[11px] leading-snug">
                            <span className="font-bold text-rose-700 dark:text-rose-300">
                              Line {item.lineNumber}:
                            </span>{" "}
                            <span className="rounded bg-rose-500/15 px-1 py-0.5">{item.text}</span>{" "}
                            <span className="font-sans font-semibold">→ {item.reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Live MTN Verification Breakdown (DB-only, ignores package GB limits) */}
                  {showLiveVerify && (liveVerifiedCount > 0 || liveUnverifiedCount > 0 || liveUnknownCount > 0 || liveVerifyChecking) && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3 pr-14 sm:pr-3 text-xs dark:border-white/10 dark:bg-white/[0.03] space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-slate-800 dark:text-slate-100">
                          Verification Breakdown
                        </p>
                        {liveVerifyChecking && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Checking…
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Verified — {liveVerifiedCount}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-1 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                          <span className="h-2 w-2 rounded-full bg-amber-500" />
                          <span>Unverified — {liveUnverifiedCount}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300/80 bg-slate-100 px-2.5 py-1 text-slate-600 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-300">
                          <span className="h-2 w-2 rounded-full bg-slate-400" />
                          <span>Unknown — {liveUnknownCount}</span>
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Checks phone number verification status against the database only (package GB limits are not checked here).
                      </p>
                    </div>
                  )}
                  </div>
                    );
                  })()}

                  {/* Text Toolbar Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!bulkText.trim() ? (
                        <button
                          type="button"
                          onClick={loadSampleText}
                          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 transition cursor-pointer"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                          <span>Insert Sample</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={copyBulkText}
                            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 transition cursor-pointer"
                            title="Copy text to clipboard"
                          >
                            {copiedBulkText ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-500" />
                                <span className="text-emerald-600 dark:text-emerald-400">Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5 text-slate-400" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setBulkText(normalizeTextNumbers(bulkText))}
                            className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 transition cursor-pointer"
                          >
                            Format Numbers
                          </button>
                          <button
                            type="button"
                            onClick={() => setBulkText("")}
                            className="inline-flex h-8 items-center gap-1 rounded-xl border border-rose-200/60 bg-rose-50/60 px-2 text-xs font-bold text-rose-600 hover:bg-rose-100 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400 transition cursor-pointer"
                            title="Clear textarea"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Clear</span>
                          </button>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (taggedLines.length > 0) {
                          commitTaggedLines();
                        } else {
                          handleText(bulkText, "pasted text");
                        }
                      }}
                      disabled={parsingQueue || (taggedLines.length === 0 && !bulkText.trim()) || !submissionEnabled || activeNetworkOff}
                      className="inline-flex h-9 items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-600 px-4 text-xs font-black text-white shadow-md transition hover:bg-emerald-500 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {parsingQueue ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Parsing &amp; Checking…</span>
                        </>
                      ) : (
                        <>
                          <ClipboardPaste className="h-4 w-4 stroke-[2.5]" />
                          <span>
                            {taggedLines.length > 0
                              ? taggedLines.some((r) => r.status === "blocked")
                                ? "Remove Blocked & Queue Orders"
                                : "Queue Edited Orders"
                              : "Parse & Queue Orders"}
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Input Syntax Guidelines */}
                  <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3 text-[11px] text-slate-500 dark:border-white/5 dark:bg-white/[0.02] space-y-1">
                    <p className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300">
                      <Info className="h-3.5 w-3.5 text-emerald-500" />
                      Syntax Format: One order per row:{" "}
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">
                        [PHONE] [GB]
                      </span>{" "}
                      (e.g. <span className="font-mono">0241234567 5gb</span> or{" "}
                      <span className="font-mono">0501234567, 10</span>)
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Automatic deduplication filters repeat recipient numbers. Excel-dropped leading zeroes (+233, 535...) are restored on the fly.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Active Queue Ledger */}
          <QueueList
            lines={lines}
            unavailableIndices={unavailableIndices}
            onRemoveUnavailable={removeUnavailableLines}
            onRemove={(i) => setLines((ls) => ls.filter((_, j) => j !== i))}
            onClear={() => setLines([])}
          />
        </div>

        {/* Right Column: Dispatch Action Center & Telemetry */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-5 lg:sticky lg:top-20">
          <SendSummary
            count={lines.length}
            total={total}
            totalGb={totalGb}
            userBalance={userBalance}
            submitting={submitting}
            dispatchProgress={dispatchProgress}
            dispatchLabel={dispatchLabel}
            submissionEnabled={submissionEnabled}
            unavailableCount={unavailableIndices.size}
            onSubmit={submit}
          />

          {/* Live Delivery Speed Telemetry Card */}
          <LiveDeliverySpeedCard network={activeNetwork} />

          {/* Instructions & Guidelines Card */}
          <div className="rounded-3xl border border-slate-200/80 bg-white/90 p-5 text-xs text-slate-500 shadow-sm backdrop-blur-xl dark:border-white/5 dark:bg-[#0c1424]/90 space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-white/5 font-black text-slate-800 dark:text-slate-200">
              <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <HelpCircle className="h-3.5 w-3.5" />
              </div>
              <h4>Bulk Dispatch Protocol</h4>
            </div>

            <ul className="space-y-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2">
                <span className="font-black text-emerald-500">1.</span>
                <span>
                  <strong>Select Network:</strong> Pick the target carrier before queueing numbers.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-black text-emerald-500">2.</span>
                <span>
                  <strong>Carrier Verification:</strong> Unverified MTN recipients will prompt a confirmation dialog to safeguard your wallet.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-black text-emerald-500">3.</span>
                <span>
                  <strong>Deduplication Guard:</strong> Duplicate numbers inside your input or against existing queue entries are filtered automatically.
                </span>
              </li>
            </ul>

            <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[10px] text-slate-400">
              <span>Toppify Gateway v2.0</span>
              <Link
                href="/dashboard/buy-now"
                className="font-bold text-emerald-600 hover:underline dark:text-emerald-400 inline-flex items-center gap-0.5"
              >
                Single Buy Portal
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation modal for Ported numbers */}
      <Dialog
        open={!!pendingPorted}
        onClose={() => setPendingPorted(null)}
        title="Ported MTN Number Detected"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-semibold">
                Your MTN order list contains number(s) with non-MTN prefixes:
              </p>
              <p>
                Normal MTN Ghana prefixes are:{" "}
                <span className="font-mono font-bold">024, 025, 053, 054, 055, 059</span>.
              </p>
            </div>
          </div>

          <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/50">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Detected Ported Number(s):
            </p>
            <ul className="space-y-1.5 text-xs font-mono">
              {pendingPorted?.portedItems.map((item) => (
                <li
                  key={item.phoneNumber}
                  className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 shadow-sm dark:bg-[#111c30]"
                >
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    {item.phoneNumber}
                  </span>
                  <span className="rounded-md bg-amber-100 px-2 py-0.5 font-sans text-[11px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    {item.detectedNetwork} prefix ({item.gbAmount} GB)
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300">
            If this recipient ported their number to <strong>MTN</strong>, they will receive the bundle
            normally. If the number has NOT been ported to MTN, the order may fail.
          </p>
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Do you want to proceed and add these orders to the queue?
          </p>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={cancelPortedAddition}
            >
              Cancel / Edit
            </Button>
            {pendingPorted && pendingPorted.nonPortedItems.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => confirmPortedAddition(false)}
                className="border-amber-300 text-amber-800 hover:bg-amber-50 dark:border-amber-600/40 dark:text-amber-300 dark:hover:bg-amber-500/10"
              >
                Skip Ported &amp; Add Remaining ({pendingPorted.nonPortedItems.length})
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => confirmPortedAddition(true)}
              className="bg-brand-600 hover:bg-brand-700 text-white"
            >
              Proceed with All ({pendingPorted?.toAdd.length ?? 0})
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Confirmation modal for Unverified numbers */}
      <Dialog
        open={!!pendingUnverified}
        onClose={() => setPendingUnverified(null)}
        title="Unverified MTN Number(s) Detected"
      >
        {(() => {
          if (!pendingUnverified) return null;
          const unverifiedSet = new Set(pendingUnverified.unverifiedNumbers);
          const knownSet = new Set(pendingUnverified.knownUnverifiedNumbers ?? []);
          const unknownSet = new Set(pendingUnverified.unknownNumbers ?? []);
          const unverifiedLines = pendingUnverified.toAdd.filter((l) =>
            unverifiedSet.has(l.phoneNumber)
          );
          const maxGb = pendingUnverified.allowUnverifiedMaxGb || 5;
          const blockedLines = unverifiedLines.filter(
            (l) => !pendingUnverified.allowUnverifiedSmallGb || l.gbAmount > maxGb
          );
          const blockedSet = new Set(blockedLines.map((l) => l.phoneNumber));
          const allowedLines = pendingUnverified.toAdd.filter(
            (l) => !blockedSet.has(l.phoneNumber)
          );
          const unverifiedAllowedLines = unverifiedLines.filter(
            (l) => !blockedSet.has(l.phoneNumber)
          );
          const knownUnverifiedAllowedLines = unverifiedAllowedLines.filter((l) =>
            knownSet.has(l.phoneNumber)
          );
          const unknownAllowedLines = unverifiedAllowedLines.filter((l) =>
            unknownSet.has(l.phoneNumber) || !knownSet.has(l.phoneNumber)
          );
          const verifiedCount = pendingUnverified.verifiedItems.length;
          const canProceedSmallGb =
            pendingUnverified.allowUnverifiedSmallGb && blockedLines.length === 0;

          return (
            <div className="space-y-4">
              {/* 4-Category Verification Breakdown */}
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50/90 p-3 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-center gap-1.5 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-rose-700 dark:text-rose-300">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                  <span>Blocked — {blockedLines.length}</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-amber-700 dark:text-amber-300">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                  <span>Unverified — {knownUnverifiedAllowedLines.length}</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-amber-700 dark:text-amber-300">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                  <span>Unknown — {unknownAllowedLines.length}</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span>Verified — {verifiedCount}</span>
                </div>
              </div>

              <div
                className={`flex items-start gap-3 rounded-xl border p-3 ${
                  canProceedSmallGb
                    ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                    : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                }`}
              >
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  {blockedLines.length > 0 && pendingUnverified.allowUnverifiedSmallGb ? (
                    <p className="font-semibold leading-relaxed">
                      {blockedLines.length} number{blockedLines.length === 1 ? " has" : "s have"} been blocked because unverified and unknown numbers cannot buy data more than {maxGb}GB — Click{" "}
                      <button
                        type="button"
                        onClick={editBlockedNumbers}
                        className="underline font-bold hover:opacity-80 cursor-pointer"
                      >
                        &ldquo;here&rdquo;
                      </button>{" "}
                      to edit them.
                    </p>
                  ) : (
                    <>
                      <p className="font-semibold">
                        {pendingUnverified.unverifiedNumbers.length} MTN number(s) have not been verified yet.
                      </p>
                      <p>
                        {canProceedSmallGb
                          ? `These orders are within 1GB–${maxGb}GB. Would you like to proceed anyway? Once the number is verified, they will receive their data.`
                          : "MTN Number Verification is currently enforced on the platform. Orders for unverified numbers are blocked until verified."}
                      </p>
                    </>
                  )}
                </div>
              </div>

              <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Flagged Number(s) ({pendingUnverified.unverifiedNumbers.length}):
                </p>
                <ul className="space-y-1.5 text-xs font-mono">
                  {pendingUnverified.unverifiedNumbers.map((num) => {
                    const line = pendingUnverified.toAdd.find((l) => l.phoneNumber === num);
                    const isBlockedSize =
                      !pendingUnverified.allowUnverifiedSmallGb ||
                      (line ? line.gbAmount > maxGb : false);
                    const isUnknown = unknownSet.has(num) || !knownSet.has(num);
                    return (
                      <li
                        key={num}
                        className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 shadow-sm dark:bg-[#111c30]"
                      >
                        <span className="font-bold text-slate-800 dark:text-slate-100">{num}</span>
                        <span
                          className={`rounded-md px-2 py-0.5 font-sans text-[11px] font-semibold ${
                            isBlockedSize
                              ? "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                          }`}
                        >
                          {isBlockedSize ? "Blocked" : isUnknown ? "Unknown" : "Unverified"} {line ? `(${line.gbAmount} GB)` : ""}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300">
                {canProceedSmallGb
                  ? "Click Yes to proceed with all orders, or remove the unverified number(s) and continue with verified orders only."
                  : "You can copy or remove these unverified numbers and proceed with the remaining verified orders."}
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {unverifiedAllowedLines.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyLineItems(unverifiedAllowedLines, "unverified", "unverified")}
                    className="gap-1.5 cursor-pointer"
                  >
                    {copiedUnverified ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-amber-500" />
                        <span>Copy Unverified ({unverifiedAllowedLines.length})</span>
                      </>
                    )}
                  </Button>
                )}

                {blockedLines.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyLineItems(blockedLines, "blocked", "blocked")}
                    className="gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10 cursor-pointer"
                  >
                    {copiedBlocked ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-rose-500" />
                        <span>Copy Blocked ({blockedLines.length})</span>
                      </>
                    )}
                  </Button>
                )}

                {blockedLines.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={editBlockedNumbers}
                    className="gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-indigo-300 dark:hover:bg-indigo-500/10 cursor-pointer"
                  >
                    <span>Edit Blocked ({blockedLines.length})</span>
                  </Button>
                )}

                {blockedLines.length > 0 && allowedLines.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => removeBlockedAndProceed(allowedLines, blockedLines.length)}
                    className="bg-[#4F46E5] hover:bg-[#4338CA] text-white cursor-pointer"
                  >
                    Remove Blocked &amp; Proceed ({allowedLines.length})
                  </Button>
                )}

                {pendingUnverified.verifiedItems.length > 0 && blockedLines.length === 0 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => confirmUnverifiedAddition(false)}
                    className="bg-brand-600 hover:bg-brand-700 text-white cursor-pointer"
                  >
                    Remove Unverified &amp; Proceed ({pendingUnverified.verifiedItems.length})
                  </Button>
                )}

                {canProceedSmallGb && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => confirmUnverifiedAddition(true)}
                    className="bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
                  >
                    Yes, Proceed Anyway ({pendingUnverified.toAdd.length})
                  </Button>
                )}
              </div>
            </div>
          );
        })()}
      </Dialog>

      {/* Insufficient Balance Prompt Dialog */}
      <Dialog
        open={!!insufficientBalanceModal}
        onClose={() => setInsufficientBalanceModal(null)}
        title="Insufficient Wallet Balance"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-semibold text-sm">
                You do not have enough wallet balance to send these orders.
              </p>
              <p className="text-red-700 dark:text-red-300">
                {insufficientBalanceModal?.message || "Please top up your wallet to proceed."}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-800 dark:bg-slate-900/50">
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Required</p>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {formatGHS(insufficientBalanceModal?.needed ?? 0)}
              </p>
            </div>
            <div className="border-x border-slate-200 dark:border-slate-800">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Current Balance</p>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {formatGHS(insufficientBalanceModal?.balance ?? 0)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-red-500 dark:text-red-400">Top-Up Needed</p>
              <p className="text-sm font-bold text-red-600 dark:text-red-400">
                {formatGHS(insufficientBalanceModal?.deficit ?? 0)}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <p className="font-semibold">✓ Your numbers have NOT been cleared</p>
            <p className="mt-0.5 text-emerald-700 dark:text-emerald-400">
              All {insufficientBalanceModal?.orders.length ?? 0} order(s) remain safely preserved in your queue and paste box. You can copy them below, or top up your wallet and return anytime — your orders will still be here.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={copyInsufficientBalanceOrders}
              className="gap-1.5"
            >
              {copiedFromModal ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Copied {insufficientBalanceModal?.orders.length} orders!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-500" />
                  <span>Copy Numbers ({insufficientBalanceModal?.orders.length})</span>
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setInsufficientBalanceModal(null)}
            >
              Keep &amp; Close
            </Button>
            <Link href="/dashboard/billing">
              <Button
                type="button"
                size="sm"
                className="bg-brand-600 hover:bg-brand-700 text-white gap-1.5"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span>Top Up Wallet</span>
              </Button>
            </Link>
          </div>
        </div>
      </Dialog>

      {/* Account Data Prices Modal for Selected Network */}
      <Dialog
        open={showPricesModal}
        onClose={() => setShowPricesModal(false)}
        title={`${NETWORK_LABELS[activeNetwork] ?? activeNetwork} Data Prices`}
        description="Your current account pricing for the selected network."
      >
        <div className="space-y-3">
          {loading ? (
            <div className="py-8 text-center">
              <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#4F46E5]" />
            </div>
          ) : activeNetworkPackages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E2E8F0] dark:border-[#252B3B] p-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              No active packages available for {NETWORK_LABELS[activeNetwork] ?? activeNetwork} right now.
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#252B3B] rounded-xl border border-[#E2E8F0] dark:border-[#252B3B]">
              {activeNetworkPackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="flex items-center justify-between px-3.5 py-2.5 bg-white dark:bg-[#11141D] hover:bg-[#F8FAFC] dark:hover:bg-[#1A1F2C] transition-colors"
                >
                  <div>
                    <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {pkg.gbAmount} GB
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {pkg.name}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold tabular-nums text-[#4F46E5] dark:text-[#818CF8]">
                    {formatGHS(pkg.price ?? 0)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowPricesModal(false)}
              className="cursor-pointer"
            >
              Close
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
