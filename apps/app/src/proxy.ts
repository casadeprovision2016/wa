import { NextResponse, type NextRequest } from "next/server";
import { decryptSession, SESSION_COOKIE } from "@/lib/auth/session";

const PROTECTED_PREFIXES = ["/dashboard", "/campaigns", "/settings"];
const AUTH_ONLY_ROUTES = [
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/check-email",
  "/auth/error",
];

function logRequest(req: NextRequest, status: number, durationMs: number) {
  const ts = new Date().toISOString();
  const ua = req.headers.get("user-agent") ?? "-";
  console.log(
    `[access] ${ts} ${req.method} ${req.nextUrl.pathname} ${status} ${durationMs}ms ua="${ua}"`,
  );
}

export async function proxy(req: NextRequest) {
  const start = process.hrtime.bigint();
  const { pathname } = req.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
  const isAuthRoute = AUTH_ONLY_ROUTES.some((p) => pathname.startsWith(p));

  let res: NextResponse;
  if (!isProtected && !isAuthRoute) {
    res = NextResponse.next();
    logRequest(req, res.status, Number(process.hrtime.bigint() - start) / 1e6);
    return res;
  }

  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  const session = await decryptSession(cookie);
  const isAuthed = !!session?.user?.sub;

  if (isProtected && !isAuthed) {
    const url = req.nextUrl.clone();
    url.pathname = "/sign-in";
    url.searchParams.set("next", pathname);
    res = NextResponse.redirect(url);
    logRequest(req, res.status, Number(process.hrtime.bigint() - start) / 1e6);
    return res;
  }

  if (isAuthRoute && isAuthed) {
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    res = NextResponse.redirect(url);
    logRequest(req, res.status, Number(process.hrtime.bigint() - start) / 1e6);
    return res;
  }

  res = NextResponse.next();
  logRequest(req, res.status, Number(process.hrtime.bigint() - start) / 1e6);
  return res;
}

export const config = {
  matcher: [
    "/((?!api/auth|_next/static|_next/image|favicon.ico|.*\\.svg$|.*\\.png$|.*\\.jpg$).*)",
  ],
};
