import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE = "mycedinet_session";
const secretString = process.env.AUTH_SECRET || "dev-insecure-secret-change-me-replace-in-prod";
const secret = new TextEncoder().encode(secretString);

const ADMIN_ONLY_PREFIXES = [
  "/admin/users",
  "/admin/settings",
  "/admin/api",
  "/admin/audit-logs",
  "/admin/pricing",
  "/admin/packages",
];

import { cleanDomain } from "@/lib/storefront-utils";

const STOREFRONT_DOMAIN = cleanDomain(
  process.env.STOREFRONT_DOMAIN || process.env.NEXT_PUBLIC_STOREFRONT_DOMAIN,
  "topiphy.com"
);
const BUYDATA_DOMAIN = cleanDomain(
  process.env.BUYDATA_DOMAIN || process.env.NEXT_PUBLIC_BUYDATA_DOMAIN,
  "buydata.topiphy.com"
);
const AGENT_DOMAIN = cleanDomain(
  process.env.AGENT_DOMAIN || process.env.NEXT_PUBLIC_AGENT_DOMAIN,
  "agent.topiphy.com"
);
const VERIFY_DOMAIN = cleanDomain(
  process.env.VERIFY_DOMAIN || process.env.NEXT_PUBLIC_VERIFY_DOMAIN,
  "verify.topiphy.com"
);
const MAIN_DOMAIN = cleanDomain(
  process.env.MAIN_DOMAIN || process.env.NEXT_PUBLIC_MAIN_DOMAIN,
  "topit9.com"
);

const LEGAL_PATHS = new Set([
  "/terms",
  "/terms-of-service",
  "/privacy",
  "/privacy-policy",
  "/refund-policy",
  "/refunds",
  "/cancellation-policy",
]);

const AGENT_RESERVED_PATHS = new Set([
  "agent",
  "admin",
  "dashboard",
  "api",
  "v1",
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "store",
  "about",
  "faq",
  "reviews",
  "terms",
  "terms-of-service",
  "privacy",
  "privacy-policy",
  "refund-policy",
  "refunds",
  "cancellation-policy",
  "maintenance",
  "icon.svg",
  "apple-icon.png",
  "favicon.ico",
]);

const AGENT_ALLOWED_DASHBOARD_SECTIONS = new Set([
  "send",
  "buy-now",
  "spin",
  "orders",
  "not-received",
  "billing",
  "transactions",
  "affiliate",
  "storefront",
  "profile",
  "mtn-verification",
  "packages",
  "products",
  "reports",
  "customers",
]);

async function getSessionRole(request: NextRequest): Promise<string | null> {
  const token =
    request.cookies.get("commontech_session")?.value ||
    request.cookies.get(SESSION_COOKIE)?.value ||
    request.cookies.get("tskconnect_session")?.value;
  if (!token) return null;
  try {
    const { payload: verified } = await jwtVerify(token, secret, {
      issuer: ["commontech", "mycedinet", "tskconnect"],
    });
    const role = (verified as { role?: unknown }).role;
    return typeof role === "string" ? role : null;
  } catch {
    return null;
  }
}

function timingSafeEqualEdge(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const rawHost = request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const host = cleanDomain(rawHost);
  const isLocalhost = host.startsWith("localhost") || host.startsWith("127.0.0.1");

  // ---------------------------------------------------------------------------
  // -1. VERIFIED CUSTOM STOREFRONT DOMAIN ROUTING (injected by Nginx + secret)
  // ---------------------------------------------------------------------------
  const customSlugHeader = (request.headers.get("x-storefront-slug") || "").trim().toLowerCase();
  const nginxSecretHeader = request.headers.get("x-nginx-domain-secret") || "";
  const expectedNginxSecret = process.env.NGINX_DOMAIN_SECRET || "";
  const isVerifiedCustomDomain =
    Boolean(customSlugHeader) &&
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(customSlugHeader) &&
    Boolean(expectedNginxSecret) &&
    expectedNginxSecret.length >= 16 &&
    timingSafeEqualEdge(nginxSecretHeader, expectedNginxSecret);

  if (isVerifiedCustomDomain) {
    // Block dashboard & admin on reseller custom domains
    if (pathname.startsWith("/admin") || pathname.startsWith("/dashboard")) {
      return NextResponse.redirect(`https://${MAIN_DOMAIN}/login`);
    }

    // Serve dedicated storefront icons
    if (
      pathname === "/favicon.ico" ||
      pathname === "/favicon.svg" ||
      pathname === "/icon.svg" ||
      pathname === "/icon.png" ||
      pathname === "/apple-icon.png"
    ) {
      const url = request.nextUrl.clone();
      url.pathname =
        pathname === "/favicon.ico"
          ? "/store/favicon.ico"
          : pathname === "/apple-icon.png"
            ? "/store/apple-icon.png"
            : pathname === "/icon.png"
              ? "/store/icon.png"
              : "/store/icon.svg";
      return NextResponse.rewrite(url);
    }

    // Allow API, static assets, and legal pages directly
    if (
      pathname.startsWith("/api") ||
      pathname.startsWith("/_next") ||
      pathname.includes(".") ||
      LEGAL_PATHS.has(pathname)
    ) {
      return NextResponse.next();
    }

    // Strip redundant /store/:slug prefix if requested directly
    const basePrefix = `/store/${customSlugHeader}`;
    if (pathname === basePrefix || pathname === `${basePrefix}/`) {
      const cleanUrl = request.nextUrl.clone();
      cleanUrl.pathname = "/";
      return NextResponse.redirect(cleanUrl);
    }
    if (pathname.startsWith(`${basePrefix}/`)) {
      const cleanUrl = request.nextUrl.clone();
      cleanUrl.pathname = pathname.slice(basePrefix.length) || "/";
      return NextResponse.redirect(cleanUrl);
    }

    // Rewrite clean custom-domain paths into the storefront route:
    // / -> /store/:slug
    // /mtn -> /store/:slug/mtn
    // /track -> /store/:slug/track
    // /order/:ref -> /store/:slug/order/:ref
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" || pathname === "" ? basePrefix : `${basePrefix}${pathname}`;
    return NextResponse.rewrite(url);
  }

  const isStorefrontDomain =
    !isLocalhost &&
    (host === STOREFRONT_DOMAIN ||
      host === BUYDATA_DOMAIN ||
      host === "topiphy.com" ||
      host === "buydata.topiphy.com");
  const isAgentDomain =
    !isLocalhost && (host === AGENT_DOMAIN || host === "agent.topiphy.com");
  const isVerifyDomain =
    !isLocalhost && (host === VERIFY_DOMAIN || host === "verify.topiphy.com");

  // ---------------------------------------------------------------------------
  // 0. PUBLIC VERIFICATION REQUEST PORTAL (verify.topiphy.com)
  // ---------------------------------------------------------------------------
  if (isVerifyDomain) {
    if (
      pathname.startsWith("/api/public/verify") ||
      pathname.startsWith("/_next") ||
      pathname.includes(".")
    ) {
      return NextResponse.next();
    }
    if (pathname !== "/verify") {
      const url = request.nextUrl.clone();
      url.pathname = "/verify";
      url.search = "";
      return NextResponse.rewrite(url);
    }
    return NextResponse.next();
  }

  // ---------------------------------------------------------------------------
  // 1. STOREFRONT DOMAIN ROUTING (topiphy.com / buydata.topiphy.com)
  // ---------------------------------------------------------------------------
  if (isStorefrontDomain) {
    // Prevent access to management dashboard & admin panel on the storefront domain
    if (pathname.startsWith("/admin") || pathname.startsWith("/dashboard")) {
      return NextResponse.redirect(`https://${MAIN_DOMAIN}/login`);
    }

    // Serve dedicated storefront favicon and app icons
    if (
      pathname === "/favicon.ico" ||
      pathname === "/favicon.svg" ||
      pathname === "/icon.svg" ||
      pathname === "/icon.png" ||
      pathname === "/apple-icon.png"
    ) {
      const url = request.nextUrl.clone();
      if (pathname === "/favicon.ico") {
        url.pathname = "/store/favicon.ico";
      } else if (pathname === "/apple-icon.png") {
        url.pathname = "/store/apple-icon.png";
      } else if (pathname === "/icon.png") {
        url.pathname = "/store/icon.png";
      } else {
        url.pathname = "/store/icon.svg";
      }
      return NextResponse.rewrite(url);
    }

    // Allow API endpoints, internal assets, and static files to execute directly
    if (
      pathname.startsWith("/api") ||
      pathname.startsWith("/_next") ||
      pathname.includes(".")
    ) {
      return NextResponse.next();
    }

    // Allow legal policies and compliance pages to be served directly
    if (LEGAL_PATHS.has(pathname)) {
      return NextResponse.next();
    }

    // Normalize legacy /store URLs to clean root URLs
    if (pathname === "/store" || pathname === "/store/") {
      const cleanUrl = request.nextUrl.clone();
      cleanUrl.pathname = "/";
      return NextResponse.redirect(cleanUrl);
    }
    if (pathname.startsWith("/store/")) {
      const cleanPath = pathname.replace(/^\/store/, "");
      const cleanUrl = request.nextUrl.clone();
      cleanUrl.pathname = cleanPath || "/";
      return NextResponse.redirect(cleanUrl);
    }

    // Handle Storefront root (e.g. custom domain)
    // Rewrites to /store which renders the dedicated storefront homepage
    if (pathname === "/" || pathname === "") {
      const url = request.nextUrl.clone();
      url.pathname = "/store";
      return NextResponse.rewrite(url);
    }

    // Rewrite clean storefront paths:
    // /:slug -> /store/:slug
    // /:slug/mtn -> /store/:slug/mtn
    // /:slug/track -> /store/:slug/track
    // /:slug/order/:ref -> /store/:slug/order/:ref
    const url = request.nextUrl.clone();
    url.pathname = `/store${pathname}`;
    return NextResponse.rewrite(url);
  }

  // ---------------------------------------------------------------------------
  // 2. SUB-AGENT PORTAL & RECRUITMENT ROUTING (agent.topiphy.com)
  // ---------------------------------------------------------------------------
  if (isAgentDomain) {
    // Allow API endpoints, internal assets, static files, and legal pages directly
    if (
      pathname.startsWith("/api") ||
      pathname.startsWith("/_next") ||
      pathname.includes(".") ||
      LEGAL_PATHS.has(pathname)
    ) {
      return NextResponse.next();
    }

    // Block admin, API management, and API docs on agent.topiphy.com
    if (
      pathname === "/admin" ||
      pathname.startsWith("/admin/") ||
      pathname === "/dashboard/api" ||
      pathname.startsWith("/dashboard/api/") ||
      pathname === "/dashboard/api-docs" ||
      pathname.startsWith("/dashboard/api-docs/")
    ) {
      const url = request.nextUrl.clone();
      url.pathname = "/agent";
      url.search = "";
      return NextResponse.redirect(url);
    }

    const role = await getSessionRole(request);

    // Root URL: authenticated sub-agents go to /agent, guests go to /agent/login
    if (pathname === "/" || pathname === "") {
      const url = request.nextUrl.clone();
      url.pathname = role ? "/agent" : "/agent/login";
      url.search = "";
      return NextResponse.redirect(url);
    }

    // Map /login and /register to /agent/login and /agent/register
    if (pathname === "/login") {
      const url = request.nextUrl.clone();
      url.pathname = role ? "/agent" : "/agent/login";
      url.search = role ? "" : search;
      return NextResponse.redirect(url);
    }
    if (pathname === "/register") {
      const url = request.nextUrl.clone();
      url.pathname = role ? "/agent" : "/agent/register";
      url.search = role ? "" : search;
      return NextResponse.redirect(url);
    }

    // Allow /agent and /agent/* routes
    if (pathname === "/agent" || pathname.startsWith("/agent/")) {
      const isForceLoggedOut =
        request.nextUrl.searchParams.get("logged_out") === "1" ||
        request.nextUrl.searchParams.get("blocked") === "1";
      if ((pathname === "/agent/login" || pathname === "/agent/register") && role) {
        if (isForceLoggedOut) {
          const res = NextResponse.next();
          res.cookies.delete(SESSION_COOKIE);
          res.cookies.delete("commontech_session");
          res.cookies.delete("tskconnect_session");
          return res;
        }
        const url = request.nextUrl.clone();
        url.pathname = "/agent";
        url.search = "";
        return NextResponse.redirect(url);
      }
      return NextResponse.next();
    }

    // Allow only approved /dashboard/* sections on agent.topiphy.com
    if (pathname === "/dashboard" || pathname === "/dashboard/") {
      const url = request.nextUrl.clone();
      url.pathname = "/agent";
      url.search = "";
      return NextResponse.redirect(url);
    }
    if (pathname.startsWith("/dashboard/")) {
      const section = pathname.slice("/dashboard/".length).split("/")[0];
      if (AGENT_ALLOWED_DASHBOARD_SECTIONS.has(section)) {
        return NextResponse.next();
      }
      const url = request.nextUrl.clone();
      url.pathname = "/agent";
      url.search = "";
      return NextResponse.redirect(url);
    }

    // Single-segment non-reserved path /:code -> rewrite to /agent/:code (recruitment link)
    const segments = pathname.split("/").filter(Boolean);
    if (segments.length === 1) {
      const segment = segments[0];
      if (
        !AGENT_RESERVED_PATHS.has(segment.toLowerCase()) &&
        !segment.startsWith("_") &&
        !segment.includes(".") &&
        /^[a-zA-Z0-9_-]{3,32}$/.test(segment)
      ) {
        const url = request.nextUrl.clone();
        url.pathname = `/agent/${segment}`;
        return NextResponse.rewrite(url);
      }
    }

    return NextResponse.next();
  }

  // ---------------------------------------------------------------------------
  // 3. MAIN PLATFORM ROUTING (topit9.com / localhost)
  // ---------------------------------------------------------------------------

  // Friendly /@slug redirects to the dedicated storefront domain (or rewrites in local dev)
  if (pathname.startsWith("/@")) {
    const slug = pathname.slice(2).replace(/\/+$/, "");
    if (/^[a-z0-9-]{3,32}$/.test(slug)) {
      if (isLocalhost) {
        const url = request.nextUrl.clone();
        url.pathname = `/store/${slug}`;
        return NextResponse.rewrite(url);
      }
      return NextResponse.redirect(`https://${STOREFRONT_DOMAIN}/${slug}`);
    }
  }

  // On localhost, allow clean direct /:slug testing (e.g. http://localhost:3000/lofaq-data-hub)
  const RESERVED_PATHS = new Set([
    "admin",
    "agent",
    "dashboard",
    "api",
    "v1",
    "login",
    "register",
    "forgot-password",
    "reset-password",
    "store",
    "terms",
    "terms-of-service",
    "privacy",
    "privacy-policy",
    "refund-policy",
    "refunds",
    "cancellation-policy",
    "maintenance",
    "icon.svg",
    "apple-icon.png",
    "favicon.ico",
  ]);

  if (isLocalhost && pathname !== "/") {
    const firstSegment = pathname.slice(1).split("/")[0];
    if (
      !RESERVED_PATHS.has(firstSegment) &&
      !firstSegment.startsWith("_") &&
      !firstSegment.includes(".") &&
      /^[a-z0-9-]{3,32}$/.test(firstSegment)
    ) {
      const url = request.nextUrl.clone();
      url.pathname = `/store${pathname}`;
      return NextResponse.rewrite(url);
    }
  }

  // If in production on main domain and visitor accesses /store/slug, redirect to clean storefront domain
  if (!isLocalhost && pathname.startsWith("/store/")) {
    const cleanPath = pathname.replace(/^\/store/, "");
    return NextResponse.redirect(`https://${STOREFRONT_DOMAIN}${cleanPath}${search}`);
  }

  const role = await getSessionRole(request);
  const isAuthPage = pathname === "/login" || pathname === "/register";
  const isLegalPage = LEGAL_PATHS.has(pathname);
  const isForceLoggedOut =
    request.nextUrl.searchParams.get("logged_out") === "1" ||
    request.nextUrl.searchParams.get("blocked") === "1";

  if (isAuthPage && role) {
    if (isForceLoggedOut) {
      const res = NextResponse.next();
      res.cookies.delete(SESSION_COOKIE);
      res.cookies.delete("commontech_session");
      res.cookies.delete("tskconnect_session");
      return res;
    }
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Root URL redirection: authenticated users go to /dashboard, guests go to /login
  if (pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = role ? "/dashboard" : "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (!pathname.startsWith("/admin") && !pathname.startsWith("/api/admin")) {
    if (isAuthPage || isLegalPage) return NextResponse.next();
  }

  // Protect admin pages
  if (pathname.startsWith("/admin")) {
    if (!role) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = `?next=${encodeURIComponent(pathname + search)}`;
      return NextResponse.redirect(url);
    }
    if (role !== "ADMIN" && role !== "MANAGER") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      url.search = "";
      return NextResponse.redirect(url);
    }
    // ADMIN-only sections (MANAGER is not allowed)
    if (
      role !== "ADMIN" &&
      ADMIN_ONLY_PREFIXES.some((p) => pathname.startsWith(p))
    ) {
      const url = request.nextUrl.clone();
      url.pathname = "/admin";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - static asset images (png, jpg, jpeg, gif, webp)
     */
    "/((?!_next/static|_next/image|.*\\.(?:png|jpg|jpeg|gif|webp)$).*)",
  ],
};
