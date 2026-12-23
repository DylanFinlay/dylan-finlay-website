export type RetailerId =
  | "amazon"
  | "bestbuy"
  | "staples"
  | "walmart"
  | "canadiantire"
  | "homedepot"
  | "homehardware";

export type PresetId = "tech" | "home" | "all";

export interface RetailerConfig {
  id: RetailerId;
  name: string;
  shortName: string;
  domain: string;
  accentColor: string;
  badgeBg: string;
  badgeText: string;
  /** Lowercased source names or domains that identify this Canadian retailer. */
  sourceMatchers: string[];
  domainMatchers: string[];
  /** Builds a direct search URL on the retailer's Canadian website. */
  searchUrl: (query: string) => string;
}

export interface PresetConfig {
  id: PresetId;
  label: string;
  description: string;
  stores: RetailerId[];
}

export const DEFAULT_LOCATION = "Ottawa, Ontario, Canada";
export const DEFAULT_LOCATION_LABEL = "Ontario / Manotick (CAD)";
export const DEFAULT_POSTAL_CODE = "K4M1B2";

export const RETAILERS: RetailerConfig[] = [
  {
    id: "amazon",
    name: "Amazon.ca",
    shortName: "Amazon",
    domain: "amazon.ca",
    accentColor: "#ff9900",
    badgeBg: "bg-amber-100",
    badgeText: "text-amber-900",
    sourceMatchers: ["amazon.ca", "amazon ca", "amazon canada", "amazon"],
    domainMatchers: ["amazon.ca"],
    searchUrl: (q) => `https://www.amazon.ca/s?k=${encodeURIComponent(q)}`,
  },
  {
    id: "bestbuy",
    name: "Best Buy",
    shortName: "Best Buy",
    domain: "bestbuy.ca",
    accentColor: "#0046be",
    badgeBg: "bg-blue-100",
    badgeText: "text-blue-900",
    sourceMatchers: ["best buy canada", "best buy", "bestbuy.ca"],
    domainMatchers: ["bestbuy.ca"],
    searchUrl: (q) =>
      `https://www.bestbuy.ca/en-ca/search?search=${encodeURIComponent(q)}`,
  },
  {
    id: "staples",
    name: "Staples",
    shortName: "Staples",
    domain: "staples.ca",
    accentColor: "#cc0000",
    badgeBg: "bg-red-100",
    badgeText: "text-red-900",
    sourceMatchers: ["staples canada", "staples", "staples.ca", "bureau en gros"],
    domainMatchers: ["staples.ca"],
    searchUrl: (q) =>
      `https://www.staples.ca/search?query=${encodeURIComponent(q)}`,
  },
  {
    id: "walmart",
    name: "Walmart",
    shortName: "Walmart",
    domain: "walmart.ca",
    accentColor: "#0071ce",
    badgeBg: "bg-sky-100",
    badgeText: "text-sky-900",
    sourceMatchers: ["walmart canada", "walmart", "walmart.ca"],
    domainMatchers: ["walmart.ca"],
    searchUrl: (q) =>
      `https://www.walmart.ca/en/search?q=${encodeURIComponent(q)}`,
  },
  {
    id: "canadiantire",
    name: "Canadian Tire",
    shortName: "Canadian Tire",
    domain: "canadiantire.ca",
    accentColor: "#e31837",
    badgeBg: "bg-rose-100",
    badgeText: "text-rose-900",
    sourceMatchers: ["canadian tire", "canadiantire.ca"],
    domainMatchers: ["canadiantire.ca"],
    searchUrl: (q) =>
      `https://www.canadiantire.ca/en/search-results.html?q=${encodeURIComponent(q)}`,
  },
  {
    id: "homedepot",
    name: "Home Depot",
    shortName: "Home Depot",
    domain: "homedepot.ca",
    accentColor: "#f96302",
    badgeBg: "bg-orange-100",
    badgeText: "text-orange-900",
    sourceMatchers: [
      "the home depot canada",
      "home depot canada",
      "the home depot",
      "home depot",
      "homedepot.ca",
    ],
    domainMatchers: ["homedepot.ca"],
    searchUrl: (q) =>
      `https://www.homedepot.ca/search?q=${encodeURIComponent(q)}`,
  },
  {
    id: "homehardware",
    name: "Home Hardware",
    shortName: "Home Hardware",
    domain: "homehardware.ca",
    accentColor: "#c8102e",
    badgeBg: "bg-red-100",
    badgeText: "text-red-900",
    sourceMatchers: ["home hardware", "homehardware.ca"],
    domainMatchers: ["homehardware.ca"],
    searchUrl: (q) =>
      `https://www.homehardware.ca/en/search?query=${encodeURIComponent(q)}`,
  },
];

export const RETAILER_MAP: Record<RetailerId, RetailerConfig> = RETAILERS.reduce(
  (acc, retailer) => {
    acc[retailer.id] = retailer;
    return acc;
  },
  {} as Record<RetailerId, RetailerConfig>,
);

export const PRESETS: PresetConfig[] = [
  {
    id: "tech",
    label: "Tech & Everyday",
    description: "Amazon, Best Buy, Staples, Walmart",
    stores: ["amazon", "bestbuy", "staples", "walmart"],
  },
  {
    id: "home",
    label: "Tools & Home",
    description: "Amazon, Canadian Tire, Home Depot, Home Hardware",
    stores: ["amazon", "canadiantire", "homedepot", "homehardware"],
  },
  {
    id: "all",
    label: "All Stores",
    description: "All 7 configured Canadian retailers",
    stores: RETAILERS.map((r) => r.id),
  },
];

export const EXAMPLE_QUERIES = [
  "AirPods Pro",
  "DeWalt 20V cordless drill",
  "Sony WH-1000XM5",
  "Milwaukee tape measure",
];

/**
 * Matches a Google Shopping source string and/or product URL to one of the
 * configured Canadian retailers. Rejects obvious US-only retailer domains
 * (.com) when a URL clearly points outside Canada.
 */
export function matchRetailer(
  source?: string,
  url?: string,
): RetailerId | null {
  const cleanSource = (source ?? "").trim().toLowerCase();
  const hostname = extractHostname(url);

  // Reject explicit US domains for dual-country chains so USD prices don't mix in.
  if (
    hostname &&
    (hostname.endsWith("amazon.com") ||
      hostname.endsWith("walmart.com") ||
      hostname.endsWith("bestbuy.com") ||
      hostname.endsWith("staples.com") ||
      hostname.endsWith("homedepot.com"))
  ) {
    return null;
  }

  // Prefer explicit Canadian domain match first.
  if (hostname) {
    for (const retailer of RETAILERS) {
      if (retailer.domainMatchers.some((d) => hostname.endsWith(d))) {
        return retailer.id;
      }
    }
  }

  // Fall back to merchant source label returned by Google Shopping (gl=ca).
  if (cleanSource) {
    for (const retailer of RETAILERS) {
      if (
        retailer.sourceMatchers.some(
          (m) =>
            cleanSource === m ||
            cleanSource.startsWith(`${m} `) ||
            cleanSource.includes(m),
        )
      ) {
        // Guard against "Amazon.com" explicitly in source name
        if (retailer.id === "amazon" && cleanSource.includes("amazon.com")) {
          return null;
        }
        return retailer.id;
      }
    }
  }

  return null;
}

export function extractHostname(url?: string): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function isRetailerId(value: string): value is RetailerId {
  return value in RETAILER_MAP;
}
