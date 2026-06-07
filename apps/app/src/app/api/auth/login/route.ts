import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";
import {
  buildAuthorizeUrl,
  generatePKCE,
  getDiscovery,
  randomString,
} from "@/lib/auth/oidc";

const PKCE_COOKIE = "oidc_pkce";
const STATE_COOKIE = "oidc_state";
const NONCE_COOKIE = "oidc_nonce";
const NEXT_COOKIE = "oidc_next";
const COOKIE_MAX_AGE = 10 * 60;

function nextRedirectPath(req: NextRequest): string {
  return req.nextUrl.searchParams.get("next") ?? publicEnv.POST_LOGIN_REDIRECT;
}

// GET: inicia o fluxo OIDC (PKCE) redirecionando para o Keycloak.
// O login via e-mail + senha vive em lib/auth/actions.ts (Server Action).
export async function GET(req: NextRequest) {
  const discovery = await getDiscovery();
  const { codeVerifier, codeChallenge } = await generatePKCE();
  const state = randomString(24);
  const nonce = randomString(24);
  const next = nextRedirectPath(req);

  const appUrl = publicEnv.APP_URL || `${req.nextUrl.protocol}//${req.nextUrl.host}`;
  const redirectUri = `${appUrl.replace(/\/$/, "")}/api/auth/callback`;

  const authorizeUrl = buildAuthorizeUrl({
    authorizationEndpoint: discovery.authorization_endpoint,
    clientId: publicEnv.OIDC_CLIENT_ID,
    redirectUri,
    state,
    nonce,
    codeChallenge,
  });

  const res = NextResponse.redirect(authorizeUrl);
  const base = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  };
  res.cookies.set(PKCE_COOKIE, codeVerifier, base);
  res.cookies.set(STATE_COOKIE, state, base);
  res.cookies.set(NONCE_COOKIE, nonce, base);
  res.cookies.set(NEXT_COOKIE, next, base);
  return res;
}
