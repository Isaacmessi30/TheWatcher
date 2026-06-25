import { jwtVerify } from "jose/jwt/verify";
import { NextRequest, NextResponse } from "next/server";
import { getJwtSecretBytes } from "@/lib/auth-secret";

const AUTH_ROUTES = new Set(["/login", "/signup", "/forgot-password"]);

function appOrigin(request: NextRequest): string {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_APP_URL) {
    return new URL(process.env.NEXT_PUBLIC_APP_URL).origin;
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host");
  const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProtocol || request.nextUrl.protocol.replace(":", "") || "http";

  if (host && /^[a-z0-9.-]+(?::\d+)?$/i.test(host) && ["http", "https"].includes(protocol)) {
    return `${protocol}://${host}`;
  }

  return request.nextUrl.origin;
}

function redirectTo(request: NextRequest, pathname: string): URL {
  return new URL(pathname, appOrigin(request));
}

async function hasValidSession(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get("auth-token")?.value;
  if (!token) return false;

  try {
    await jwtVerify(token, getJwtSecretBytes(), { algorithms: ["HS256"] });
    return true;
  } catch {
    return false;
  }
}

function loginRedirect(request: NextRequest): NextResponse {
  const url = redirectTo(request, "/login");
  url.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  // Don’t delete cookies here; if the auth token is still valid, this would break login flows.
  // Clear cookies only on explicit logout.
  return NextResponse.redirect(url);
}


export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const authenticated = await hasValidSession(request);

  if (pathname === "/") {
    return NextResponse.redirect(redirectTo(request, authenticated ? "/dashboard" : "/login"));
  }

  if (AUTH_ROUTES.has(pathname)) {
    return authenticated
      ? NextResponse.redirect(redirectTo(request, "/dashboard"))
      : NextResponse.next();
  }

  return authenticated ? NextResponse.next() : loginRedirect(request);
}

export const config = {
  matcher: [
    "/",
    "/login",
    "/signup",
    "/forgot-password",
    "/dashboard/:path*",
    "/product-info/:path*",
    "/watchlist/:path*",
    "/snipe/:path*",
    "/notifications/:path*",
    "/account/:path*",
    "/dev/:path*",
    "/premium/:path*",
  ],
};
