import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  checkRateLimit,
  createSessionToken,
  getClientIp,
  isPasswordConfigured,
  isRequestAuthenticated,
  verifyPassword,
} from "@/lib/price-compare/auth";
import { getConfiguredProviders } from "@/lib/price-compare/providers";
import { NextResponse, type NextRequest } from "next/server";

export async function GET(req: NextRequest) {
  return NextResponse.json(
    {
      authenticated: isRequestAuthenticated(req),
      passwordConfigured: isPasswordConfigured(),
      providers: getConfiguredProviders(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

function isSecureRequest(req: NextRequest): boolean {
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0]?.trim() === "https";
  }
  return req.nextUrl.protocol === "https:";
}

export async function POST(req: NextRequest) {
  if (!isPasswordConfigured()) {
    return NextResponse.json(
      { error: "Password protection is not configured on the server yet." },
      { status: 503 },
    );
  }

  const ip = getClientIp(req);
  const limit = checkRateLimit(`pc-auth:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many attempts. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      },
      { status: 429 },
    );
  }

  let body: { password?: unknown };
  try {
    body = (await req.json()) as { password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const password = typeof body.password === "string" ? body.password : "";
  if (!verifyPassword(password)) {
    return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
  }

  const token = createSessionToken();
  const res = NextResponse.json(
    {
      authenticated: true,
      providers: getConfiguredProviders(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );

  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  return res;
}

export async function DELETE(req: NextRequest) {
  const res = NextResponse.json(
    { authenticated: false },
    { headers: { "Cache-Control": "no-store" } },
  );
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: "/",
    maxAge: 0,
  });
  return res;
}
