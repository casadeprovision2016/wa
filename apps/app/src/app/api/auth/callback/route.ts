import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";
import {
  decodeJwtPayload,
  exchangeCodeForTokens,
  getDiscovery,
} from "@/lib/auth/oidc";
import {
  clearSessionCookie,
  setSessionCookie,
  userFromIdToken,
} from "@/lib/auth/session";

const PKCE_COOKIE = "oidc_pkce";
const STATE_COOKIE = "oidc_state";
const NONCE_COOKIE = "oidc_nonce";
const NEXT_COOKIE = "oidc_next";

function clearAllCookies(res: NextResponse) {
  for (const name of [PKCE_COOKIE, STATE_COOKIE, NONCE_COOKIE, NEXT_COOKIE]) {
    res.cookies.delete(name);
  }
}

export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  const cookies = req.cookies;
  const codeVerifier = cookies.get(PKCE_COOKIE)?.value;
  const expectedState = cookies.get(STATE_COOKIE)?.value;
  const expectedNonce = cookies.get(NONCE_COOKIE)?.value;
  const next = cookies.get(NEXT_COOKIE)?.value ?? publicEnv.POST_LOGIN_REDIRECT;

  const fail = async (reason: string) => {
    const redirect = url.clone();
    redirect.pathname = "/auth/error";
    redirect.search = `?reason=${encodeURIComponent(reason)}`;
    await clearSessionCookie();
    const res = NextResponse.redirect(redirect);
    clearAllCookies(res);
    return res;
  };

  if (error) {
    return fail(`oidc_${error}`);
  }
  if (!code || !state) return fail("missing_code_or_state");
  if (!codeVerifier || !expectedState) return fail("missing_pkce_state");
  if (state !== expectedState) return fail("state_mismatch");

  try {
    const discovery = await getDiscovery();
    const appUrl = publicEnv.APP_URL || `${url.protocol}//${url.host}`;
    const redirectUri = `${appUrl.replace(/\/$/, "")}/api/auth/callback`;

    const tokens = await exchangeCodeForTokens({
      tokenEndpoint: discovery.token_endpoint,
      clientId: publicEnv.OIDC_CLIENT_ID,
      code,
      codeVerifier,
      redirectUri,
    });

    const claims = tokens.id_token
      ? (decodeJwtPayload<Record<string, unknown>>(tokens.id_token) ?? {})
      : {};
    if (expectedNonce && claims["nonce"] !== expectedNonce) {
      return fail("nonce_mismatch");
    }
    if (!claims["sub"]) return fail("invalid_id_token");

    const user = userFromIdToken(claims);
    const expiresAt = Date.now() + tokens.expires_in * 1000;

    await setSessionCookie({
      user,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token ?? null,
      idToken: tokens.id_token ?? null,
      expiresAt,
    });

    const dest = url.clone();
    dest.pathname = next.startsWith("/") ? next : `/${next}`;
    dest.search = "";
    const res = NextResponse.redirect(dest);
    clearAllCookies(res);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown_error";
    return fail(`exchange_failed: ${message.slice(0, 80)}`);
  }
}
