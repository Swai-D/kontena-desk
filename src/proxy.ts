import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "kd_session";
const PUBLIC_PATHS = ["/login", "/setup", "/lock", "/api/health"];

// Quick, optimistic check: no session cookie means no need to render anything.
// The real check (token valid, user active, role allowed) happens on the server in each layout/page.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PATHS.includes(pathname)) return NextResponse.next();
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();

  // Background requests from the page (heartbeat, polling) should get a plain "not signed in", not a login page.
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Please sign in" }, { status: 401 });

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Skip Next internals and static template assets.
  matcher: ["/((?!_next/|assets/|favicon).*)"],
};
