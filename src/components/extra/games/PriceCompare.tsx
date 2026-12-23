"use client";

import type {
  ProductListing,
  ProviderName,
} from "@/lib/price-compare/providers";
import {
  DEFAULT_LOCATION_LABEL,
  EXAMPLE_QUERIES,
  PRESETS,
  RETAILER_MAP,
  RETAILERS,
  type PresetId,
  type RetailerId,
} from "@/lib/price-compare/retailers";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";

interface BroadSearchResponse {
  mode: "broad";
  query: string;
  provider: ProviderName;
  creditsUsed: number;
  cached: boolean;
  fetchedAt: number;
  byRetailer: Record<RetailerId, ProductListing[]>;
  otherRetailers: ProductListing[];
  warnings: string[];
}

interface SingleStoreResponse {
  mode: "single_store";
  query: string;
  storeId: RetailerId;
  listings: ProductListing[];
  provider: ProviderName;
  cached: boolean;
  creditsUsed: number;
  fetchedAt: number;
}

type SortMode = "relevance" | "price_asc";

const RECENT_SEARCHES_KEY = "df_price_compare_recent_v1";
const SELECTED_STORES_KEY = "df_price_compare_stores_v1";
const MAX_LISTINGS_PER_STORE = 3;

function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  return `${Math.floor(diffMin / 60)}h ago`;
}

function formatReviews(count: number): string {
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`;
  return String(count);
}

function ProductThumbnail({
  src,
  alt,
}: {
  src?: string | null;
  alt: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] shrink-0 rounded-lg bg-white/80 border border-slate-200 flex items-center justify-center text-slate-400">
        <ShoppingBag size={20} aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] shrink-0 rounded-lg bg-white border border-slate-200 overflow-hidden flex items-center justify-center p-1">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="max-w-full max-h-full object-contain"
      />
    </div>
  );
}

export default function PriceCompare() {
  // ---- Auth & setup state ----
  const [authLoading, setAuthLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [passwordConfigured, setPasswordConfigured] = useState(true);
  const [providers, setProviders] = useState<ProviderName[]>([]);
  const [passwordInput, setPasswordInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // ---- Search & filter state ----
  const [queryInput, setQueryInput] = useState("");
  const [selectedStores, setSelectedStores] = useState<RetailerId[]>(
    PRESETS[0].stores,
  );
  const [sortMode, setSortMode] = useState<SortMode>("relevance");
  const [minPriceInput, setMinPriceInput] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  // ---- Results state ----
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [result, setResult] = useState<BroadSearchResponse | null>(null);
  const [deepChecking, setDeepChecking] = useState<Partial<Record<RetailerId, boolean>>>({});
  const [storeErrors, setStoreErrors] = useState<Partial<Record<RetailerId, string>>>({});
  const [showOtherRetailers, setShowOtherRetailers] = useState(false);

  // Load auth status + saved preferences on mount
  useEffect(() => {
    let active = true;

    async function checkAuth() {
      try {
        const res = await fetch("/api/price-compare/auth", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          authenticated: boolean;
          passwordConfigured: boolean;
          providers: ProviderName[];
        };
        if (!active) return;
        setAuthenticated(data.authenticated);
        setPasswordConfigured(data.passwordConfigured);
        setProviders(data.providers ?? []);
      } catch {
        // Ignore network hiccup on initial check
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    try {
      const savedRecent = localStorage.getItem(RECENT_SEARCHES_KEY);
      if (savedRecent) {
        const parsed = JSON.parse(savedRecent);
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed.filter((v): v is string => typeof v === "string").slice(0, 6));
        }
      }
      const savedStores = localStorage.getItem(SELECTED_STORES_KEY);
      if (savedStores) {
        const parsed = JSON.parse(savedStores);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter(
            (id): id is RetailerId => typeof id === "string" && id in RETAILER_MAP,
          );
          if (valid.length > 0) setSelectedStores(valid);
        }
      }
    } catch {
      // Ignore localStorage errors in private browsing
    }

    checkAuth();
    return () => {
      active = false;
    };
  }, []);

  function persistStores(next: RetailerId[]) {
    setSelectedStores(next);
    try {
      localStorage.setItem(SELECTED_STORES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }

  function recordRecentSearch(q: string) {
    setRecentSearches((prev) => {
      const next = [q, ...prev.filter((item) => item.toLowerCase() !== q.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  const activePresetId: PresetId | null = useMemo(() => {
    const selectedSet = new Set(selectedStores);
    for (const preset of PRESETS) {
      if (
        preset.stores.length === selectedSet.size &&
        preset.stores.every((s) => selectedSet.has(s))
      ) {
        return preset.id;
      }
    }
    return null;
  }, [selectedStores]);

  function applyPreset(presetId: PresetId) {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (preset) persistStores([...preset.stores]);
  }

  function toggleStore(id: RetailerId) {
    if (selectedStores.includes(id)) {
      // Always keep at least one store toggled on
      if (selectedStores.length === 1) return;
      persistStores(selectedStores.filter((s) => s !== id));
    } else {
      const ordered = RETAILERS.map((r) => r.id).filter(
        (rid) => rid === id || selectedStores.includes(rid),
      );
      persistStores(ordered);
    }
  }

  async function handleUnlock(e: FormEvent) {
    e.preventDefault();
    if (!passwordInput.trim() || authSubmitting) return;

    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/price-compare/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        providers?: ProviderName[];
        error?: string;
      };
      if (!res.ok) {
        setAuthError(data.error || "Unable to unlock.");
        return;
      }
      setAuthenticated(true);
      setProviders(data.providers ?? []);
      setPasswordInput("");
    } catch {
      setAuthError("Network error while unlocking. Please try again.");
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleLock() {
    try {
      await fetch("/api/price-compare/auth", { method: "DELETE" });
    } catch {
      // Ignore errors
    }
    setAuthenticated(false);
    setResult(null);
    setSearchError(null);
  }

  async function executeSearch(rawQuery: string, forceRefresh = false) {
    const q = rawQuery.trim();
    if (q.length < 2) {
      setSearchError("Type at least 2 characters to compare prices.");
      return;
    }

    setQueryInput(q);
    setSearching(true);
    setSearchError(null);
    setStoreErrors({});
    setShowOtherRetailers(false);

    try {
      const res = await fetch("/api/price-compare/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          includeAmazonFallback: selectedStores.includes("amazon"),
          forceRefresh,
        }),
      });
      const data = (await res.json()) as BroadSearchResponse & { error?: string };

      if (res.status === 401) {
        setAuthenticated(false);
        setAuthError("Your session expired. Enter the password to continue.");
        return;
      }

      if (!res.ok) {
        setSearchError(data.error || "Search failed. Please try again.");
        return;
      }

      setResult(data);
      recordRecentSearch(q);
    } catch {
      setSearchError("Network error while searching. Please try again.");
    } finally {
      setSearching(false);
    }
  }

  async function handleDeepCheckStore(storeId: RetailerId) {
    if (!result || deepChecking[storeId]) return;

    setDeepChecking((prev) => ({ ...prev, [storeId]: true }));
    setStoreErrors((prev) => ({ ...prev, [storeId]: undefined }));

    try {
      const res = await fetch("/api/price-compare/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: result.query,
          storeId,
        }),
      });
      const data = (await res.json()) as SingleStoreResponse & { error?: string };

      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }

      if (!res.ok) {
        setStoreErrors((prev) => ({
          ...prev,
          [storeId]: data.error || "Store lookup failed.",
        }));
        return;
      }

      setResult((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          byRetailer: {
            ...prev.byRetailer,
            [storeId]: data.listings,
          },
        };
      });
    } catch {
      setStoreErrors((prev) => ({
        ...prev,
        [storeId]: "Network error checking store.",
      }));
    } finally {
      setDeepChecking((prev) => ({ ...prev, [storeId]: false }));
    }
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    executeSearch(queryInput, false);
  }

  const minPrice = useMemo(() => {
    const parsed = Number(minPriceInput);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [minPriceInput]);

  // Process listings per selected store: apply min price filter, sort, and slice top 3
  const storeViewData = useMemo(() => {
    if (!result) return null;

    const entries = selectedStores.map((storeId) => {
      const raw = result.byRetailer[storeId] ?? [];
      const filtered = raw.filter((item) => {
        if (minPrice <= 0) return true;
        if (item.price === null) return false;
        return item.price >= minPrice;
      });

      const sorted = [...filtered];
      if (sortMode === "price_asc") {
        sorted.sort((a, b) => {
          if (a.price === null && b.price === null) return a.position - b.position;
          if (a.price === null) return 1;
          if (b.price === null) return -1;
          return a.price - b.price;
        });
      }

      const topListings = sorted.slice(0, MAX_LISTINGS_PER_STORE);
      const priced = topListings.filter((item) => item.price !== null);
      const lowestListing =
        priced.length > 0
          ? priced.reduce((best, cur) =>
              (cur.price ?? Infinity) < (best.price ?? Infinity) ? cur : best,
            )
          : null;

      return {
        storeId,
        retailer: RETAILER_MAP[storeId],
        totalRaw: raw.length,
        topListings,
        lowestListing,
      };
    });

    const allLowest = entries
      .map((e) => e.lowestListing)
      .filter((item): item is ProductListing => item !== null && item.price !== null);

    const bestOverall =
      allLowest.length > 0
        ? allLowest.reduce((best, cur) =>
            (cur.price ?? Infinity) < (best.price ?? Infinity) ? cur : best,
          )
        : null;

    const matchedStoreCount = entries.filter((e) => e.topListings.length > 0).length;

    return {
      entries,
      bestOverall,
      matchedStoreCount,
    };
  }, [result, selectedStores, sortMode, minPrice]);

  // ---- Loading state ----
  if (authLoading) {
    return (
      <div className="tile-light-blue flex items-center justify-center py-16">
        <div className="flex items-center gap-2.5 text-ob-1 font-medium">
          <Loader2 size={20} className="animate-spin" />
          <span>Checking access...</span>
        </div>
      </div>
    );
  }

  // ---- Password Gate ----
  if (!authenticated) {
    return (
      <div className="tile-light-blue">
        <div className="max-w-md mx-auto tile-sand">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-ob-2/10 text-ob-2 flex items-center justify-center shrink-0">
              <Lock size={20} />
            </div>
            <div>
              <h2 className="text-xl! font-semibold text-ob-1">
                Protected Tool
              </h2>
              <p className="text-xs text-slate-600">{DEFAULT_LOCATION_LABEL}</p>
            </div>
          </div>

          <p className="text-sm text-slate-700 mb-5">
            This price checker is password-protected to keep its free API quota
            reserved for personal use. Once unlocked, this browser stays signed
            in for 30 days.
          </p>

          {!passwordConfigured ? (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3.5 text-sm text-amber-900 flex items-start gap-2.5">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>
                Set <code className="font-mono text-xs">PRICE_COMPARE_PASSWORD</code>{" "}
                in your environment variables to enable access.
              </span>
            </div>
          ) : (
            <form onSubmit={handleUnlock} className="space-y-3">
              <div>
                <label
                  htmlFor="pc-password"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="pc-password"
                    type={showPassword ? "text" : "password"}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter password"
                    autoComplete="current-password"
                    autoFocus
                    className="w-full rounded-lg bg-white border border-slate-300 px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-ob-2 focus:ring-2 focus:ring-ob-5/30"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 p-1"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {authError && (
                <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authSubmitting || !passwordInput.trim()}
                className="extra-action-btn w-full py-2.5 px-4 text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {authSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Unlocking...
                  </>
                ) : (
                  <>
                    <Lock size={15} />
                    Unlock Price Compare
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ---- Main Unlocked Interface ----
  const noProviderConfigured = providers.length === 0;

  return (
    <div className="space-y-5">
      {/* Control Panel */}
      <div className="tile-light-blue">
        {/* Top meta bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-ob-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-med-sand/85 text-ob-1">
              <MapPin size={13} className="text-ob-2" />
              {DEFAULT_LOCATION_LABEL}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/75 text-slate-700">
              <Tag size={13} className="text-ob-2" />
              Top {MAX_LISTINGS_PER_STORE} per store
            </span>
          </div>

          <button
            type="button"
            onClick={handleLock}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ob-1/80 hover:text-ob-1 bg-white/60 hover:bg-white/90 px-2.5 py-1 rounded-full transition-colors cursor-pointer"
            title="Lock tool and clear session cookie"
          >
            <LogOut size={13} />
            Lock
          </button>
        </div>

        {/* Missing API key notice */}
        {noProviderConfigured && (
          <div className="mb-4 rounded-xl bg-amber-50 border border-amber-300 p-3.5 text-sm text-amber-950 flex items-start gap-2.5">
            <AlertCircle size={18} className="shrink-0 mt-0.5 text-amber-700" />
            <div>
              <p className="font-semibold text-amber-950">
                Free search API key not configured yet
              </p>
              <p className="text-xs text-amber-900 mt-0.5">
                Add <code className="font-mono">SERPER_API_KEY</code> (free
                2,500 credits at serper.dev) or{" "}
                <code className="font-mono">SERPAPI_API_KEY</code> to enable
                live price lookups. Direct store search links below still work.
              </p>
            </div>
          </div>
        )}

        {/* Search Input Row */}
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col sm:flex-row gap-2.5 mb-4"
        >
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder='Search a product (e.g. "AirPods Pro", "DeWalt 20V drill")'
              className="w-full rounded-xl bg-white border border-white/80 pl-10 pr-9 py-3 text-sm sm:text-base text-slate-900 placeholder:text-slate-400 shadow-xs focus:outline-none focus:ring-2 focus:ring-ob-2"
            />
            {queryInput && (
              <button
                type="button"
                onClick={() => setQueryInput("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={searching || queryInput.trim().length < 2 || noProviderConfigured}
            className="extra-action-btn px-5 py-3 text-sm sm:text-base flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            {searching ? (
              <>
                <Loader2 size={17} className="animate-spin" />
                Searching...
              </>
            ) : (
              <>
                <Search size={17} />
                Compare Prices
              </>
            )}
          </button>
        </form>

        {/* Presets */}
        <div className="mb-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-ob-1/80 mb-1.5">
            Store Presets
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                    isActive
                      ? "bg-ob-1 text-white shadow-xs"
                      : "bg-med-sand/85 text-ob-1 hover:bg-med-sand"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Individual Store Toggles */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-ob-1/80">
              Included Stores ({selectedStores.length}/{RETAILERS.length})
            </span>
            <span className="text-[11px] text-ob-1/75">
              Toggling filters results instantly
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {RETAILERS.map((retailer) => {
              const enabled = selectedStores.includes(retailer.id);
              return (
                <button
                  key={retailer.id}
                  type="button"
                  onClick={() => toggleStore(retailer.id)}
                  aria-pressed={enabled}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition-all cursor-pointer ${
                    enabled
                      ? "bg-white text-slate-900 border-ob-2 shadow-xs"
                      : "bg-white/45 text-slate-600 border-transparent hover:bg-white/75"
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: enabled ? retailer.accentColor : "#94a3b8",
                    }}
                  />
                  <span>{retailer.shortName}</span>
                  {enabled && <Check size={13} className="text-ob-2" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick examples / recent searches when idle */}
        {!result && !searching && (
          <div className="mt-4 pt-3.5 border-t border-ob-1/15 space-y-2.5">
            {recentSearches.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-ob-1/80 mr-1 inline-flex items-center gap-1">
                  <Clock size={12} />
                  Recent:
                </span>
                {recentSearches.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => executeSearch(item)}
                    disabled={noProviderConfigured}
                    className="text-xs px-2.5 py-1 rounded-full bg-white/80 hover:bg-white text-ob-1 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-ob-1/80 mr-1 inline-flex items-center gap-1">
                <Sparkles size={12} />
                Try:
              </span>
              {EXAMPLE_QUERIES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => executeSearch(example)}
                  disabled={noProviderConfigured}
                  className="text-xs px-2.5 py-1 rounded-full bg-med-sand/80 hover:bg-med-sand text-ob-1 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Error banner */}
      {searchError && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 flex items-start gap-2.5">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <span>{searchError}</span>
        </div>
      )}

      {/* Loading skeleton */}
      {searching && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {selectedStores.map((id) => (
            <div key={id} className="tile-sand animate-pulse">
              <div className="flex items-center justify-between mb-4">
                <div className="h-5 w-32 bg-slate-300/70 rounded" />
                <div className="h-5 w-20 bg-slate-300/70 rounded-full" />
              </div>
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex gap-3">
                    <div className="w-16 h-16 bg-slate-300/60 rounded-lg shrink-0" />
                    <div className="flex-1 space-y-2 py-1">
                      <div className="h-4 bg-slate-300/60 rounded w-5/6" />
                      <div className="h-4 bg-slate-300/60 rounded w-1/3" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Results View */}
      {result && storeViewData && !searching && (
        <div className="space-y-5">
          {/* Summary + Client-side Controls */}
          <div className="tile-sand flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              {storeViewData.bestOverall ? (
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rsf-orange/20 text-ob-1">
                      Lowest Found
                    </span>
                    <span className="text-xl sm:text-2xl font-bold text-ob-1">
                      {storeViewData.bestOverall.priceFormatted}
                    </span>
                    <span className="text-xs font-medium text-slate-600">
                      at {storeViewData.bestOverall.sourceName}
                    </span>
                  </div>
                  <a
                    href={storeViewData.bestOverall.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs sm:text-sm text-ob-2 hover:underline line-clamp-1"
                  >
                    {storeViewData.bestOverall.title}
                  </a>
                </div>
              ) : (
                <div>
                  <p className="font-semibold text-ob-1 text-sm sm:text-base">
                    Results for &ldquo;{result.query}&rdquo;
                  </p>
                  <p className="text-xs text-slate-600">
                    No priced matches in the currently enabled stores. Try
                    toggling more stores or clicking Deep Check below.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-slate-600">
                <span>
                  {storeViewData.matchedStoreCount} of {selectedStores.length}{" "}
                  stores matched
                </span>
                <span>•</span>
                <span>
                  {result.cached
                    ? `Cached (${formatRelativeTime(result.fetchedAt)})`
                    : `Live (${result.creditsUsed} credit${result.creditsUsed === 1 ? "" : "s"})`}
                </span>
              </div>
            </div>

            {/* Client-side Sort, Min Price & Refresh */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex rounded-lg bg-white/80 border border-slate-200 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSortMode("relevance")}
                  className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                    sortMode === "relevance"
                      ? "bg-ob-2 text-white"
                      : "text-slate-700 hover:text-ob-1"
                  }`}
                >
                  Top Matches
                </button>
                <button
                  type="button"
                  onClick={() => setSortMode("price_asc")}
                  className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                    sortMode === "price_asc"
                      ? "bg-ob-2 text-white"
                      : "text-slate-700 hover:text-ob-1"
                  }`}
                >
                  Lowest Price
                </button>
              </div>

              <label className="inline-flex items-center gap-1.5 bg-white/80 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700">
                <span className="text-slate-500">Min $</span>
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={minPriceInput}
                  onChange={(e) => setMinPriceInput(e.target.value)}
                  placeholder="0"
                  aria-label="Minimum CAD price filter"
                  className="w-14 bg-transparent text-slate-900 font-medium focus:outline-none"
                />
              </label>

              <button
                type="button"
                onClick={() => executeSearch(result.query, true)}
                title="Bypass cache and fetch fresh prices"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/80 hover:bg-white border border-slate-200 text-xs font-medium text-ob-2 transition-colors cursor-pointer"
              >
                <RefreshCw size={13} />
                Refresh
              </button>
            </div>
          </div>

          {/* Warnings from provider (e.g. Amazon fallback issue) */}
          {result.warnings.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900">
              {result.warnings.join(" ")}
            </div>
          )}

          {/* Retailer Cards Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {storeViewData.entries.map(
              ({ storeId, retailer, topListings, lowestListing, totalRaw }) => {
                const isBestStore =
                  Boolean(storeViewData.bestOverall) &&
                  Boolean(lowestListing) &&
                  storeViewData.bestOverall?.retailerId === storeId &&
                  storeViewData.bestOverall?.price === lowestListing?.price;
                const isDeepLoading = Boolean(deepChecking[storeId]);
                const storeErr = storeErrors[storeId];

                return (
                  <div
                    key={storeId}
                    className={`tile-sand flex flex-col ${
                      isBestStore ? "ring-2 ring-rsf-orange" : ""
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pb-3 mb-3 border-b border-ob-1/10">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: retailer.accentColor }}
                        />
                        <h3 className="text-lg! font-semibold text-ob-1 whitespace-nowrap">
                          {retailer.name}
                        </h3>
                        {isBestStore && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rsf-orange text-white shrink-0">
                            Best
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {lowestListing?.priceFormatted && (
                          <span className="text-sm font-bold text-ob-2">
                            from {lowestListing.priceFormatted}
                          </span>
                        )}
                        <a
                          href={retailer.searchUrl(result.query)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-ob-2 hover:text-ob-1 bg-white/80 hover:bg-white px-2.5 py-1 rounded-lg border border-slate-200 transition-colors"
                          title={`Search "${result.query}" directly on ${retailer.name}`}
                        >
                          Store
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>

                    {/* Store Listings */}
                    {topListings.length > 0 ? (
                      <div className="space-y-3 flex-1">
                        {topListings.map((item) => (
                          <a
                            key={item.id}
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex gap-3 p-2.5 rounded-xl bg-white/75 hover:bg-white border border-transparent hover:border-ob-6 transition-all group"
                          >
                            <ProductThumbnail
                              src={item.imageUrl}
                              alt={item.title}
                            />

                            <div className="min-w-0 flex-1 flex flex-col justify-between">
                              <p className="text-sm font-medium text-slate-900 group-hover:text-ob-2 line-clamp-2 leading-snug">
                                {item.title}
                              </p>

                              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                                {item.priceFormatted ? (
                                  <span className="text-base font-bold text-ob-1">
                                    {item.priceFormatted}
                                  </span>
                                ) : (
                                  <span className="text-xs font-medium text-slate-500">
                                    Check price on site
                                  </span>
                                )}

                                {item.oldPriceFormatted &&
                                  item.oldPrice &&
                                  item.price &&
                                  item.oldPrice > item.price && (
                                    <span className="text-xs text-slate-400 line-through">
                                      {item.oldPriceFormatted}
                                    </span>
                                  )}

                                {item.rating !== null &&
                                  item.rating !== undefined && (
                                    <span className="inline-flex items-center gap-0.5 text-xs text-slate-600">
                                      <Star
                                        size={11}
                                        className="fill-amber-400 text-amber-400"
                                      />
                                      {item.rating.toFixed(1)}
                                      {item.reviews ? (
                                        <span className="text-slate-400">
                                          ({formatReviews(item.reviews)})
                                        </span>
                                      ) : null}
                                    </span>
                                  )}
                              </div>

                              {(item.delivery ||
                                item.sellerNote ||
                                item.origin === "web_fallback") && (
                                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                  {item.sellerNote && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-100/80 text-amber-900 font-medium">
                                      {item.sellerNote}
                                    </span>
                                  )}
                                  {item.delivery && (
                                    <span className="truncate max-w-full">
                                      {item.delivery}
                                    </span>
                                  )}
                                  {item.origin === "web_fallback" && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                      Web listing
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col justify-center items-start gap-3 py-3 text-sm text-slate-600">
                        <p className="text-xs sm:text-sm text-slate-600">
                          {totalRaw > 0 && minPrice > 0
                            ? `${totalRaw} listing(s) hidden by your $${minPrice} min price filter.`
                            : `No ${retailer.shortName} listing showed up in the broad Canadian shopping search.`}
                        </p>

                        {storeErr && (
                          <p className="text-xs text-red-700">{storeErr}</p>
                        )}

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleDeepCheckStore(storeId)}
                            disabled={isDeepLoading}
                            className="extra-action-btn px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {isDeepLoading ? (
                              <>
                                <Loader2 size={13} className="animate-spin" />
                                Checking {retailer.shortName}...
                              </>
                            ) : (
                              <>
                                <Search size={13} />
                                Deep check {retailer.shortName}
                              </>
                            )}
                          </button>

                          <a
                            href={retailer.searchUrl(result.query)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-ob-2 border border-slate-300 transition-colors"
                          >
                            Open {retailer.shortName}
                            <ExternalLink size={12} />
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                );
              },
            )}
          </div>

          {/* Bonus: Other Canadian Retailers returned for free */}
          {result.otherRetailers.length > 0 && (
            <div className="tile-sand">
              <button
                type="button"
                onClick={() => setShowOtherRetailers((v) => !v)}
                className="w-full flex items-center justify-between gap-3 text-left cursor-pointer rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ob-2"
              >
                <div>
                  <h3 className="text-base! font-semibold text-ob-1">
                    Other Canadian Retailers Found ({result.otherRetailers.length})
                  </h3>
                  <p className="text-xs text-slate-600">
                    Extra listings returned from the same search at no extra
                    credit cost
                  </p>
                </div>
                {showOtherRetailers ? (
                  <ChevronUp size={18} className="text-ob-2 shrink-0" />
                ) : (
                  <ChevronDown size={18} className="text-ob-2 shrink-0" />
                )}
              </button>

              {showOtherRetailers && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4 pt-4 border-t border-ob-1/10">
                  {result.otherRetailers
                    .filter((item) =>
                      minPrice > 0
                        ? item.price !== null && item.price >= minPrice
                        : true,
                    )
                    .slice(0, 8)
                    .map((item) => (
                      <a
                        key={item.id}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex gap-3 p-2.5 rounded-xl bg-white/75 hover:bg-white border border-transparent hover:border-ob-6 transition-all group"
                      >
                        <ProductThumbnail
                          src={item.imageUrl}
                          alt={item.title}
                        />
                        <div className="min-w-0 flex-1">
                          <span className="inline-block text-[11px] font-semibold text-ob-2 mb-0.5">
                            {item.sourceName}
                          </span>
                          <p className="text-xs sm:text-sm font-medium text-slate-900 group-hover:text-ob-2 line-clamp-2">
                            {item.title}
                          </p>
                          <div className="mt-1 flex items-center gap-2">
                            {item.priceFormatted && (
                              <span className="text-sm font-bold text-ob-1">
                                {item.priceFormatted}
                              </span>
                            )}
                            {item.delivery && (
                              <span className="text-[11px] text-slate-500 truncate">
                                {item.delivery}
                              </span>
                            )}
                          </div>
                        </div>
                      </a>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Quick Direct Store Launchers when no live search is active yet */}
      {!result && !searching && queryInput.trim().length >= 2 && (
        <div className="tile-sand">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2.5">
            Or open &ldquo;{queryInput.trim()}&rdquo; directly on store sites
          </p>
          <div className="flex flex-wrap gap-2">
            {selectedStores.map((id) => {
              const r = RETAILER_MAP[id];
              return (
                <a
                  key={id}
                  href={r.searchUrl(queryInput.trim())}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-ob-2 transition-colors"
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: r.accentColor }}
                  />
                  {r.name}
                  <ExternalLink size={12} />
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
