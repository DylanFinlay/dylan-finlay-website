import {
  DEFAULT_LOCATION,
  DEFAULT_POSTAL_CODE,
  RETAILER_MAP,
  RETAILERS,
  matchRetailer,
  type RetailerId,
} from "./retailers";

export type ProviderName = "serper" | "serpapi";

export interface ProductListing {
  id: string;
  retailerId: RetailerId | null;
  sourceName: string;
  title: string;
  price: number | null;
  priceFormatted: string | null;
  oldPrice?: number | null;
  oldPriceFormatted?: string | null;
  url: string;
  imageUrl?: string | null;
  rating?: number | null;
  reviews?: number | null;
  delivery?: string | null;
  sellerNote?: string | null;
  snippet?: string | null;
  position: number;
  origin: "google_shopping" | "amazon_direct" | "web_fallback";
}

export interface SearchPool {
  query: string;
  provider: ProviderName;
  creditsUsed: number;
  fetchedAt: number;
  byRetailer: Record<RetailerId, ProductListing[]>;
  otherRetailers: ProductListing[];
  warnings: string[];
}

export function getConfiguredProviders(): ProviderName[] {
  const providers: ProviderName[] = [];
  if (process.env.SERPER_API_KEY?.trim()) providers.push("serper");
  if (process.env.SERPAPI_API_KEY?.trim()) providers.push("serpapi");
  return providers;
}

/**
 * Parses a CAD price string (e.g. "$299.99", "CA$1,249.00", "299.99") into a
 * numeric value. Returns null if no sensible price is found.
 */
export function parsePrice(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw * 100) / 100;
  }
  if (typeof raw !== "string") return null;

  // Match the first dollar-like number (with optional thousands commas)
  const match = raw.replace(/\s+/g, " ").match(/\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/);
  if (!match) return null;

  const whole = match[1].replace(/,/g, "");
  const cents = match[2] ? match[2].padEnd(2, "0") : "00";
  const value = Number(`${whole}.${cents}`);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

export function formatCad(price: number | null): string | null {
  if (price === null || !Number.isFinite(price)) return null;
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(price);
}

function emptyRetailerBuckets(): Record<RetailerId, ProductListing[]> {
  return RETAILERS.reduce(
    (acc, r) => {
      acc[r.id] = [];
      return acc;
    },
    {} as Record<RetailerId, ProductListing[]>,
  );
}

function dedupeListings(listings: ProductListing[]): ProductListing[] {
  const seen = new Set<string>();
  const out: ProductListing[] = [];

  for (const item of listings) {
    const key = `${item.retailerId ?? item.sourceName.toLowerCase()}::${item.title
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 60)}::${item.price ?? "na"}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }

  return out;
}

// =====================================================================
// SERPER.DEV PROVIDER (2,500 free credits on signup, no credit card)
// =====================================================================

interface SerperShoppingItem {
  title?: string;
  source?: string;
  link?: string;
  price?: string;
  delivery?: string;
  imageUrl?: string;
  rating?: number;
  ratingCount?: number;
  productId?: string;
  position?: number;
}

interface SerperOrganicItem {
  title?: string;
  link?: string;
  snippet?: string;
  position?: number;
  price?: string;
  priceRange?: string;
  currency?: string;
  rating?: number;
  ratingCount?: number;
  imageUrl?: string;
  attributes?: Record<string, string>;
}

async function fetchSerperShopping(
  query: string,
  apiKey: string,
): Promise<{ listings: ProductListing[]; credits: number }> {
  const res = await fetch("https://google.serper.dev/shopping", {
    method: "POST",
    headers: {
      "X-API-KEY": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      q: query,
      gl: "ca",
      hl: "en",
      location: DEFAULT_LOCATION,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Serper shopping error (${res.status}): ${text.slice(0, 200)}`);
  }

  const json = (await res.json()) as {
    shopping?: SerperShoppingItem[];
    credits?: number;
  };
  const items = Array.isArray(json.shopping) ? json.shopping : [];
  const credits = typeof json.credits === "number" ? json.credits : 1;

  const listings = items
    .filter((item) => Boolean(item.title))
    .filter((item) => {
      const src = (item.source ?? "").toLowerCase();
      // Drop obvious non-Canadian international resellers
      if (src.includes("desertcart")) return false;
      return true;
    })
    .map((item, idx) => {
      const price = parsePrice(item.price);
      const retailerId = matchRetailer(item.source, item.link);
      const rawSource = (item.source ?? "").trim();
      const isMarketplace = rawSource.toLowerCase().includes("marketplace");
      const fallbackUrl = retailerId
        ? RETAILER_MAP[retailerId].searchUrl(item.title!)
        : `https://www.google.ca/search?tbm=shop&q=${encodeURIComponent(item.title!)}`;

      return {
        id: item.productId || `serper-shop-${idx}-${Date.now()}`,
        retailerId,
        sourceName:
          (retailerId ? RETAILER_MAP[retailerId].name : rawSource) ||
          "Online Store",
        title: item.title!.trim(),
        price,
        priceFormatted: price !== null ? formatCad(price) : item.price ?? null,
        url: item.link?.trim() || fallbackUrl,
        imageUrl: item.imageUrl ?? null,
        rating: typeof item.rating === "number" ? item.rating : null,
        reviews: typeof item.ratingCount === "number" ? item.ratingCount : null,
        delivery: item.delivery ?? null,
        sellerNote: isMarketplace ? "Marketplace" : null,
        position: item.position ?? idx + 1,
        origin: "google_shopping" as const,
      };
    });

  return { listings, credits };
}

async function fetchSerperStoreWeb(
  query: string,
  retailerId: RetailerId,
  apiKey: string,
): Promise<ProductListing[]> {
  const retailer = RETAILER_MAP[retailerId];
  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: {
      "X-API-KEY": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      q: `site:${retailer.domain} ${query}`,
      gl: "ca",
      hl: "en",
      location: DEFAULT_LOCATION,
      num: 10,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Serper search error (${res.status}): ${text.slice(0, 200)}`);
  }

  const json = (await res.json()) as { organic?: SerperOrganicItem[] };
  const items = Array.isArray(json.organic) ? json.organic : [];

  // Filter out generic category/search landing pages when product pages exist
  const normalized = items
    .filter((item) => Boolean(item.title && item.link))
    .filter((item) => {
      const link = item.link!.toLowerCase();
      if (link.includes("/search") || link.includes("/s?k=")) return false;
      return true;
    })
    .map((item, idx) => {
      const priceFromField = parsePrice(item.price ?? item.priceRange);
      const priceFromSnippet = extractPriceFromText(item.snippet);
      const price = priceFromField ?? priceFromSnippet;

      const cleanTitle = item.title!
        .replace(/\s*[:|-]\s*(Amazon\.ca|Best Buy Canada|Staples Canada|Walmart Canada|Canadian Tire|The Home Depot Canada|Home Hardware).*$/i, "")
        .trim();

      return {
        id: `serper-web-${retailerId}-${idx}-${Date.now()}`,
        retailerId,
        sourceName: retailer.name,
        title: cleanTitle || item.title!.trim(),
        price,
        priceFormatted: formatCad(price),
        url: item.link!,
        imageUrl: item.imageUrl ?? null,
        rating: typeof item.rating === "number" ? item.rating : null,
        reviews: typeof item.ratingCount === "number" ? item.ratingCount : null,
        snippet: item.snippet ?? null,
        position: item.position ?? idx + 1,
        origin: "web_fallback" as const,
      };
    });

  // Prefer items with an extracted price first, preserving relative rank
  normalized.sort((a, b) => {
    const aHas = a.price !== null ? 0 : 1;
    const bHas = b.price !== null ? 0 : 1;
    if (aHas !== bHas) return aHas - bHas;
    return a.position - b.position;
  });

  return normalized;
}

/**
 * Extracts a likely CAD product price from a Google organic snippet
 * (e.g. "$249.99", "CA$329.00", "CDN$ 199.98").
 */
function extractPriceFromText(text?: string): number | null {
  if (!text) return null;
  const match = text.match(
    /(?:CA|CAD|CDN)?\$\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?/,
  );
  if (!match) return null;
  return parsePrice(match[0]);
}

// =====================================================================
// SERPAPI PROVIDER (250 free searches/month forever, native Amazon.ca)
// =====================================================================

interface SerpApiShoppingItem {
  position?: number;
  title?: string;
  product_id?: string;
  link?: string;
  product_link?: string;
  source?: string;
  price?: string;
  extracted_price?: number;
  old_price?: string;
  extracted_old_price?: number;
  thumbnail?: string;
  rating?: number;
  reviews?: number;
  delivery?: string;
}

interface SerpApiAmazonItem {
  position?: number;
  title?: string;
  asin?: string;
  link?: string;
  link_clean?: string;
  price?: string | number;
  extracted_price?: number;
  old_price?: string | number;
  extracted_old_price?: number;
  thumbnail?: string;
  rating?: number;
  reviews?: number;
  delivery?: string | string[];
  prime?: boolean;
}

async function fetchSerpApiShopping(
  query: string,
  apiKey: string,
): Promise<ProductListing[]> {
  const params = new URLSearchParams({
    engine: "google_shopping",
    q: query,
    gl: "ca",
    hl: "en",
    location: DEFAULT_LOCATION,
    api_key: apiKey,
  });

  const res = await fetch(`https://serpapi.com/search.json?${params.toString()}`, {
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`SerpApi shopping error (${res.status}): ${text.slice(0, 200)}`);
  }

  const json = (await res.json()) as {
    shopping_results?: SerpApiShoppingItem[];
    error?: string;
  };
  if (json.error) {
    throw new Error(`SerpApi error: ${json.error}`);
  }

  const items = Array.isArray(json.shopping_results) ? json.shopping_results : [];

  return items
    .filter((item) => Boolean(item.title && (item.link || item.product_link)))
    .map((item, idx) => {
      const price =
        typeof item.extracted_price === "number"
          ? item.extracted_price
          : parsePrice(item.price);
      const oldPrice =
        typeof item.extracted_old_price === "number"
          ? item.extracted_old_price
          : parsePrice(item.old_price);
      const url = item.link || item.product_link!;
      const retailerId = matchRetailer(item.source, url);

      return {
        id: item.product_id || `serpapi-shop-${idx}-${Date.now()}`,
        retailerId,
        sourceName:
          (retailerId ? RETAILER_MAP[retailerId].name : item.source) ||
          "Online Store",
        title: item.title!.trim(),
        price,
        priceFormatted: price !== null ? formatCad(price) : item.price ?? null,
        oldPrice,
        oldPriceFormatted:
          oldPrice !== null ? formatCad(oldPrice) : item.old_price ?? null,
        url,
        imageUrl: item.thumbnail ?? null,
        rating: typeof item.rating === "number" ? item.rating : null,
        reviews: typeof item.reviews === "number" ? item.reviews : null,
        delivery: item.delivery ?? null,
        position: item.position ?? idx + 1,
        origin: "google_shopping" as const,
      };
    });
}

async function fetchSerpApiAmazon(
  query: string,
  apiKey: string,
): Promise<ProductListing[]> {
  const params = new URLSearchParams({
    engine: "amazon",
    amazon_domain: "amazon.ca",
    k: query,
    delivery_zip: DEFAULT_POSTAL_CODE,
    api_key: apiKey,
  });

  const res = await fetch(`https://serpapi.com/search.json?${params.toString()}`, {
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`SerpApi Amazon error (${res.status}): ${text.slice(0, 200)}`);
  }

  const json = (await res.json()) as {
    organic_results?: SerpApiAmazonItem[];
    error?: string;
  };
  if (json.error) {
    throw new Error(`SerpApi Amazon error: ${json.error}`);
  }

  const items = Array.isArray(json.organic_results) ? json.organic_results : [];

  return items
    .filter((item) => Boolean(item.title && (item.link_clean || item.link)))
    .map((item, idx) => {
      const price =
        typeof item.extracted_price === "number"
          ? item.extracted_price
          : parsePrice(item.price);
      const oldPrice =
        typeof item.extracted_old_price === "number"
          ? item.extracted_old_price
          : parsePrice(item.old_price);
      const deliveryStr = Array.isArray(item.delivery)
        ? item.delivery.join(" · ")
        : item.delivery ?? (item.prime ? "Prime eligible" : null);

      return {
        id: item.asin || `serpapi-amz-${idx}-${Date.now()}`,
        retailerId: "amazon" as const,
        sourceName: "Amazon.ca",
        title: item.title!.trim(),
        price,
        priceFormatted: formatCad(price),
        oldPrice,
        oldPriceFormatted: formatCad(oldPrice),
        url: item.link_clean || item.link!,
        imageUrl: item.thumbnail ?? null,
        rating: typeof item.rating === "number" ? item.rating : null,
        reviews: typeof item.reviews === "number" ? item.reviews : null,
        delivery: deliveryStr,
        position: item.position ?? idx + 1,
        origin: "amazon_direct" as const,
      };
    });
}

async function fetchSerpApiStoreShopping(
  query: string,
  retailerId: RetailerId,
  apiKey: string,
): Promise<ProductListing[]> {
  if (retailerId === "amazon") {
    return fetchSerpApiAmazon(query, apiKey);
  }
  const retailer = RETAILER_MAP[retailerId];
  const all = await fetchSerpApiShopping(`${query} ${retailer.name}`, apiKey);
  return all.filter((item) => item.retailerId === retailerId);
}

// =====================================================================
// ORCHESTRATOR
// =====================================================================

/**
 * Performs a broad Canadian Google Shopping search (1 credit) and optionally
 * runs a targeted Amazon.ca fallback if Amazon returned no shopping results.
 */
export async function runBroadPriceSearch(
  query: string,
  options: { includeAmazonFallback?: boolean } = {},
): Promise<SearchPool> {
  const serperKey = process.env.SERPER_API_KEY?.trim();
  const serpApiKey = process.env.SERPAPI_API_KEY?.trim();

  if (!serperKey && !serpApiKey) {
    throw new Error(
      "No search provider API key is configured. Set SERPER_API_KEY or SERPAPI_API_KEY.",
    );
  }

  const provider: ProviderName = serperKey ? "serper" : "serpapi";
  const warnings: string[] = [];
  let creditsUsed = 0;

  let shoppingListings: ProductListing[] = [];
  if (provider === "serper" && serperKey) {
    const shopRes = await fetchSerperShopping(query, serperKey);
    shoppingListings = shopRes.listings;
    creditsUsed += shopRes.credits;
  } else if (serpApiKey) {
    shoppingListings = await fetchSerpApiShopping(query, serpApiKey);
    creditsUsed += 1;
  }

  const byRetailer = emptyRetailerBuckets();
  const otherRetailers: ProductListing[] = [];

  for (const item of dedupeListings(shoppingListings)) {
    if (item.retailerId) {
      byRetailer[item.retailerId].push(item);
    } else {
      otherRetailers.push(item);
    }
  }

  // Amazon.ca is frequently absent from broad Google Shopping queries in Canada.
  // Run a single targeted fallback if requested and Amazon had 0 matches.
  if (options.includeAmazonFallback && byRetailer.amazon.length === 0) {
    try {
      if (serpApiKey) {
        const amzItems = await fetchSerpApiAmazon(query, serpApiKey);
        byRetailer.amazon = dedupeListings(amzItems);
        creditsUsed += 1;
      } else if (serperKey) {
        const amzShop = await fetchSerperShopping(`${query} amazon`, serperKey);
        creditsUsed += amzShop.credits;
        const matchedAmz = dedupeListings(
          amzShop.listings.filter((item) => item.retailerId === "amazon"),
        );
        if (matchedAmz.length > 0) {
          byRetailer.amazon = matchedAmz;
        } else {
          const amzWeb = await fetchSerperStoreWeb(query, "amazon", serperKey);
          byRetailer.amazon = dedupeListings(amzWeb);
          creditsUsed += 1;
        }
      }
    } catch (err) {
      warnings.push(
        err instanceof Error
          ? `Amazon.ca fallback failed: ${err.message}`
          : "Amazon.ca fallback failed.",
      );
    }
  }

  return {
    query,
    provider,
    creditsUsed,
    fetchedAt: Date.now(),
    byRetailer,
    otherRetailers: otherRetailers.slice(0, 12),
    warnings,
  };
}

/**
 * Runs a targeted 1-credit lookup for a single store that wasn't covered in
 * the broad Google Shopping query.
 */
export async function runSingleStoreSearch(
  query: string,
  retailerId: RetailerId,
): Promise<{
  listings: ProductListing[];
  provider: ProviderName;
  creditsUsed: number;
}> {
  const serperKey = process.env.SERPER_API_KEY?.trim();
  const serpApiKey = process.env.SERPAPI_API_KEY?.trim();

  if (!serperKey && !serpApiKey) {
    throw new Error(
      "No search provider API key is configured. Set SERPER_API_KEY or SERPAPI_API_KEY.",
    );
  }

  // If SerpApi is configured and the user asked for Amazon, use native Amazon.ca engine
  if (retailerId === "amazon" && serpApiKey) {
    const listings = await fetchSerpApiAmazon(query, serpApiKey);
    return {
      listings: dedupeListings(listings),
      provider: "serpapi",
      creditsUsed: 1,
    };
  }

  if (serperKey) {
    const retailer = RETAILER_MAP[retailerId];
    const querySuffix = retailerId === "amazon" ? "amazon" : retailer.name;
    const shopRes = await fetchSerperShopping(
      `${query} ${querySuffix}`,
      serperKey,
    );
    const matched = dedupeListings(
      shopRes.listings.filter((item) => item.retailerId === retailerId),
    );
    if (matched.length > 0) {
      return {
        listings: matched,
        provider: "serper",
        creditsUsed: shopRes.credits,
      };
    }

    // If Google Shopping still missed it, fall back to site:<domain> organic search
    const webResults = await fetchSerperStoreWeb(query, retailerId, serperKey);
    return {
      listings: dedupeListings(webResults),
      provider: "serper",
      creditsUsed: shopRes.credits + 1,
    };
  }

  const listings = await fetchSerpApiStoreShopping(query, retailerId, serpApiKey!);
  return {
    listings: dedupeListings(listings),
    provider: "serpapi",
    creditsUsed: 1,
  };
}
