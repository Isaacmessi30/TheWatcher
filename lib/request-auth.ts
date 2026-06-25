import type { NextRequest } from "next/server";

export function getAuthToken(request: NextRequest): string | null {
  const authorization = request.headers.get("authorization");
  const bearer = authorization?.startsWith("Bearer ") ? authorization.slice(7).trim() : "";

  // Prefer header token when provided by the client.
  if (bearer && bearer !== "null" && bearer !== "undefined") return bearer;

  // Fallback to cookie token set by the API routes.
  return request.cookies.get("auth-token")?.value || null;
}

