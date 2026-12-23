import crypto from "crypto";
import type { NextRequest } from "next/server";

export const SESSION_COOKIE_NAME = "pc_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getPassword(): string | null {
  const pw = process.env.PRICE_COMPARE_PASSWORD?.trim();
  return pw && pw.length > 0 ? pw : null;
}

function getSigningSecret(): string | null {
  const explicit = process.env.PRICE_COMPARE_SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const pw = getPassword();
  if (!pw) return null;
  return crypto
    .createHash("sha256")
    .update(`dylan-finlay-price-compare-v1:${pw}`)
    .digest("hex");
}

export function isPasswordConfigured(): boolean {
  return getPassword() !== null;
}

/**
 * Constant-time password verification against PRICE_COMPARE_PASSWORD.
 */
export function verifyPassword(candidate: string): boolean {
  const expected = getPassword();
  if (!expected || !candidate) return false;

  const expectedHash = crypto.createHash("sha256").update(expected).digest();
  const candidateHash = crypto.createHash("sha256").update(candidate).digest();

  return crypto.timingSafeEqual(expectedHash, candidateHash);
}

/**
 * Creates a stateless HMAC-signed session token: `<expiresAtMs>.<hmacHex>`.
 */
export function createSessionToken(): string {
  const secret = getSigningSecret();
  if (!secret) {
    throw new Error("PRICE_COMPARE_PASSWORD is not configured");
  }

  const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const payload = String(expiresAt);
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");

  return `${payload}.${sig}`;
}

export function verifySessionToken(token?: string | null): boolean {
  if (!token) return false;
  const secret = getSigningSecret();
  if (!secret) return false;

  const dotIdx = token.indexOf(".");
  if (dotIdx === -1) return false;

  const payload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!payload || !providedSig) return false;

  const expiresAt = Number(payload);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
    return false;
  }

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}

export function isRequestAuthenticated(req: NextRequest): boolean {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

// ---- Lightweight in-memory rate limiter (per serverless instance) ----

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateLimitBucket>();

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip") || "unknown";
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    // Prune stale buckets occasionally to prevent unbounded growth
    if (buckets.size > 500) {
      for (const [k, v] of buckets) {
        if (now >= v.resetAt) buckets.delete(k);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}
