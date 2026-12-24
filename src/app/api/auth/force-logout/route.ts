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
 * Uses x-forwarded-host / host + x-forwarded-proto (or a relative Location header)
 * so it NEVER redirects to http://localhost:3000 behind nginx.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const target = searchParams.get("target");
  const isAgent = target === "agent";

  const redirectPath = isAgent
    ? "/agent/login?logged_out=1"
    : "/login?logged_out=1";

  const forwardedHost =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  const forwardedProto =
    request.headers.get("x-forwarded-proto") || "https";

  let response: NextResponse;
  if (forwardedHost && !forwardedHost.startsWith("localhost") && !forwardedHost.startsWith("127.0.0.1")) {
    const cleanHost = forwardedHost.split(",")[0].trim();
    const cleanProto = forwardedProto.split(",")[0].trim();
    response = NextResponse.redirect(`${cleanProto}://${cleanHost}${redirectPath}`);
  } else {
    // Relative Location header — works cleanly on localhost and any proxy setup
    response = new NextResponse(null, {
      status: 307,
      headers: {
        Location: redirectPath,
      },
    });
  }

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
