// Proxy (Next 16 name for middleware): dashboard auth + legacy dashboard
// redirects + x-pathname request header so layouts know the current path.
// Public: whole public website, /dashboard/login, /dashboard/api/login|logout,
// and /verify (public certificate verification, no login).
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Old standalone-dashboard URLs (gti-dashboard-flax.vercel.app root) now
// live under /dashboard on the main GTI domain.
const LEGACY_DASHBOARD = [
  "/cards",
  "/certificates",
  "/import",
  "/inspectors",
  "/companies",
  "/todos",
  "/inspections",
  "/welder-cards",
  "/expired",
  "/search",
  "/new",
];

function isPublicDashboard(pathname: string) {
  return (
    pathname === "/dashboard/login" ||
    pathname.startsWith("/dashboard/login/") ||
    pathname === "/dashboard/api/login" ||
    pathname === "/dashboard/api/logout"
  );
}

async function expectedToken() {
  const email = (process.env.DASHBOARD_EMAIL || "").trim().toLowerCase();
  const secret = process.env.DASHBOARD_PASSWORD || "";
  if (!email || !secret) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(email),
  );
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function b64urlToString(s: string) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

// Employee session: `v2.<base64url(payload)>.<hmac>` (see
// lib/dashboard/auth.js). Verified here so the CEO pages can refuse
// employees without a database lookup.
async function verifyEmployeeToken(token: string) {
  if (!token.startsWith("v2.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, body, sigHex] = parts;
  const secret = process.env.DASHBOARD_PASSWORD || "";
  if (!secret) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  const expectHex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  if (sigHex !== expectHex) return null;
  let payload: { role?: string; email?: string; name?: string; exp?: number } | null = null;
  try {
    payload = JSON.parse(b64urlToString(body));
  } catch {
    return null;
  }
  if (!payload || payload.role !== "employee" || !payload.email || !payload.name) return null;
  if (typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
  return payload;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Legacy standalone-dashboard URLs -> /dashboard/...
  if (pathname === "/login") {
    return NextResponse.redirect(new URL("/dashboard/login", req.url));
  }
  if (LEGACY_DASHBOARD.includes(pathname)) {
    return NextResponse.redirect(new URL("/dashboard" + pathname, req.url));
  }
  if (pathname.startsWith("/records/") || pathname.startsWith("/cities/")) {
    return NextResponse.redirect(new URL("/dashboard" + pathname, req.url));
  }

  // Pass the pathname to layouts via a request header.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pathname", pathname);
  const res = NextResponse.next({ request: { headers: requestHeaders } });

  if (!pathname.startsWith("/dashboard")) return res;
  if (isPublicDashboard(pathname)) return res;

  const expected = await expectedToken();
  // Login not configured yet (no env vars): fail closed — send visitors to
  // the login page instead of letting an unprotected dashboard through.
  // The login API answers 503 until DASHBOARD_EMAIL / DASHBOARD_PASSWORD
  // are set on the Vercel project, which is the signal to add them.
  if (!expected) {
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  const token = req.cookies.get("gti_session")?.value;
  const isCeo = !!token && token === expected;
  const employee = !isCeo && token ? await verifyEmployeeToken(token) : null;
  if (!isCeo && !employee) {
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  // The CEO dashboard is CEO-only: an employee who opens its URL goes to
  // the employee dashboard instead. There is no link to it anywhere in
  // the employee dashboard.
  if (pathname.startsWith("/dashboard/ceo") && !isCeo) {
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
