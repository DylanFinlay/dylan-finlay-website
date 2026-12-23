import {
  checkRateLimit,
  getClientIp,
  isRequestAuthenticated,
} from "@/lib/price-compare/auth";
import { TtlCache } from "@/lib/price-compare/cache";
import {
  getConfiguredProviders,
  runBroadPriceSearch,
  runSingleStoreSearch,
  type ProductListing,
  type ProviderName,
  type SearchPool,
} from "@/lib/price-compare/providers";
import { isRetailerId, type RetailerId } from "@/lib/price-compare/retailers";
import { NextResponse, type NextRequest } from "next/server";

// Module-level caches: survive across warm serverless invocations (45 min TTL).
const broadSearchCache = new TtlCache<SearchPool>(100, 45 * 60 * 1000);
const storeSearchCache = new TtlCache<{
  listings: ProductListing[];
  provider: ProviderName;
}>(150, 45 * 60 * 1000);

function normalizeQuery(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

function cacheKeyForQuery(query: string): string {
  return query.toLowerCase();
}

export async function POST(req: NextRequest) {
  if (!isRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: "Unlock with your password to search." },
      { status: 401 },
    );
  }

  if (getConfiguredProviders().length === 0) {
    return NextResponse.json(
      {
        error:
          "No free search API key is configured yet. Add SERPER_API_KEY (or SERPAPI_API_KEY) to your environment.",
      },
      { status: 503 },
    );
  }

  const ip = getClientIp(req);
  const limit = checkRateLimit(`pc-search:${ip}`, 30, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit reached. Try again in ${limit.retryAfterSec}s.`,
      },
      { status: 429 },
    );
  }

  let body: {
    query?: unknown;
    storeId?: unknown;
    includeAmazonFallback?: unknown;
    forceRefresh?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const rawQuery = typeof body.query === "string" ? body.query : "";
  const query = normalizeQuery(rawQuery);
  if (query.length < 2 || query.length > 120) {
    return NextResponse.json(
      { error: "Enter a search query between 2 and 120 characters." },
      { status: 400 },
    );
  }

  const forceRefresh = body.forceRefresh === true;
  const baseKey = cacheKeyForQuery(query);

  // ---- Mode 1: Targeted single-store deep check ----
  if (typeof body.storeId === "string") {
    if (!isRetailerId(body.storeId)) {
      return NextResponse.json({ error: "Unknown store ID." }, { status: 400 });
    }
    const storeId: RetailerId = body.storeId;
    const singleKey = `${baseKey}::${storeId}`;

    if (!forceRefresh) {
      const hit = storeSearchCache.get(singleKey);
      if (hit) {
        return NextResponse.json({
          mode: "single_store",
          query,
          storeId,
          listings: hit.value.listings,
          provider: hit.value.provider,
          cached: true,
          creditsUsed: 0,
          fetchedAt: hit.createdAt,
        });
      }
    }

    try {
      const result = await runSingleStoreSearch(query, storeId);
      const createdAt = storeSearchCache.set(singleKey, {
        listings: result.listings,
        provider: result.provider,
      });

      // Also enrich the cached broad search pool if it exists
      const broadHit = broadSearchCache.get(baseKey);
      if (broadHit) {
        const updatedPool: SearchPool = {
          ...broadHit.value,
          byRetailer: {
            ...broadHit.value.byRetailer,
            [storeId]: result.listings,
          },
        };
        broadSearchCache.set(baseKey, updatedPool);
      }

      return NextResponse.json({
        mode: "single_store",
        query,
        storeId,
        listings: result.listings,
        provider: result.provider,
        cached: false,
        creditsUsed: result.creditsUsed,
        fetchedAt: createdAt,
      });
    } catch (err) {
      console.error("Single-store search failed:", err);
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Failed to fetch store results.",
        },
        { status: 502 },
      );
    }
  }

  // ---- Mode 2: Broad multi-retailer Canadian search ----
  const includeAmazonFallback = body.includeAmazonFallback !== false;

  if (!forceRefresh) {
    const hit = broadSearchCache.get(baseKey);
    if (hit) {
      return NextResponse.json({
        mode: "broad",
        ...hit.value,
        cached: true,
        creditsUsed: 0,
        fetchedAt: hit.createdAt,
      });
    }
  }

  try {
    const pool = await runBroadPriceSearch(query, { includeAmazonFallback });
    const createdAt = broadSearchCache.set(baseKey, pool);

    // Populate single-store cache for stores that returned data
    for (const [storeKey, items] of Object.entries(pool.byRetailer) as [
      RetailerId,
      ProductListing[],
    ][]) {
      if (items.length > 0) {
        storeSearchCache.set(`${baseKey}::${storeKey}`, {
          listings: items,
          provider: pool.provider,
        });
      }
    }

    return NextResponse.json({
      mode: "broad",
      ...pool,
      cached: false,
      fetchedAt: createdAt,
    });
  } catch (err) {
    console.error("Broad price search failed:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Price comparison search failed.",
      },
      { status: 502 },
    );
  }
}
