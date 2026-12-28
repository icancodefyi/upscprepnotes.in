import { NextResponse, type NextRequest } from "next/server";

/**
 * Gives a new browser its visitor cookie from the server. Safari caps cookies written by scripts at 7 days,
 * but keeps cookies the server sets for the full year. Only page visits get one (not API calls, assets or bots without HTML).
 */
export function proxy(request: NextRequest) {
  const res = NextResponse.next();
  if (request.method !== "GET" || request.cookies.has("_vid")) return res;
  if (!(request.headers.get("accept") || "").includes("text/html")) return res;
  const id = "v" + Date.now() + Math.random().toString(36).slice(2, 12);
  res.cookies.set("_vid", id, {
    path: "/",
    maxAge: 31536000,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: false, // the tracker reads it from the page
  });
  return res;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
