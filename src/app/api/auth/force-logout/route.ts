import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/session";

export const dynamic = "force-dynamic";

const ALL_SESSION_COOKIES = [
  SESSION_COOKIE,
  "mycedinet_session",
  "commontech_session",
  "tskconnect_session",
];

/**
 * Clears all session cookies and redirects the user cleanly to the login page.
 * Used whenever getCurrentUser() fails on a server layout or SessionGuard detects
 * that a user was blocked, frozen, deleted, or had their session revoked.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const target = searchParams.get("target");
  const isAgent = target === "agent";

  const redirectPath = isAgent
    ? "/agent/login?logged_out=1"
    : "/login?logged_out=1";

  const redirectUrl = new URL(redirectPath, request.url);
  const response = NextResponse.redirect(redirectUrl);

  for (const name of ALL_SESSION_COOKIES) {
    response.cookies.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
      expires: new Date(0),
    });
  }

  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
  return response;
}
