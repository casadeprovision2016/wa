import "server-only";
import { publicEnv } from "@/lib/env";
import type {
  OIDCDiscovery,
  OIDCTokenResponse,
} from "@/types/auth";

const DISCOVERY_CACHE_TTL_MS = 10 * 60 * 1000;
let cached: { at: number; data: OIDCDiscovery } | null = null;

export async function getDiscovery(): Promise<OIDCDiscovery> {
  const now = Date.now();
  if (cached && now - cached.at < DISCOVERY_CACHE_TTL_MS) {
    return cached.data;
  }
  const url = `${publicEnv.OIDC_ISSUER}/.well-known/openid-configuration`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(
      `OIDC discovery failed (${res.status}) at ${url}`,
    );
  }
  const data = (await res.json()) as OIDCDiscovery;
  cached = { at: now, data };
  return data;
}

export function randomString(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return base64UrlEncode(arr);
}

export function base64UrlEncode(bytes: Uint8Array | string): string {
  const buf =
    typeof bytes === "string"
      ? new TextEncoder().encode(bytes)
      : bytes;
  let s = "";
  for (const b of buf) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function sha256Base64Url(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(new Uint8Array(digest));
}

export async function generatePKCE(): Promise<{
  codeVerifier: string;
  codeChallenge: string;
}> {
  const codeVerifier = randomString(48);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  return { codeVerifier, codeChallenge };
}

export function buildAuthorizeUrl(params: {
  authorizationEndpoint: string;
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  codeChallenge: string;
  scope?: string;
}): string {
  const url = new URL(params.authorizationEndpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("scope", params.scope ?? "openid profile email");
  url.searchParams.set("state", params.state);
  url.searchParams.set("nonce", params.nonce);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export async function exchangeCodeForTokens(params: {
  tokenEndpoint: string;
  clientId: string;
  code: string;
  codeVerifier: string;
  redirectUri: string;
}): Promise<OIDCTokenResponse> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: params.clientId,
    code: params.code,
    code_verifier: params.codeVerifier,
    redirect_uri: params.redirectUri,
  });
  const res = await fetch(params.tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token exchange failed: ${res.status} ${text}`);
  }
  return (await res.json()) as OIDCTokenResponse;
}

export async function refreshTokens(params: {
  tokenEndpoint: string;
  clientId: string;
  refreshToken: string;
}): Promise<OIDCTokenResponse> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: params.clientId,
    refresh_token: params.refreshToken,
  });
  const res = await fetch(params.tokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token refresh failed: ${res.status} ${text}`);
  }
  return (await res.json()) as OIDCTokenResponse;
}

export function decodeJwtPayload<T = Record<string, unknown>>(
  token: string,
): T | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const padded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
    const json = atob(padded + pad);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export function buildEndSessionUrl(params: {
  endSessionEndpoint: string;
  idTokenHint?: string;
  postLogoutRedirectUri: string;
  clientId: string;
}): string {
  const url = new URL(params.endSessionEndpoint);
  if (params.idTokenHint) url.searchParams.set("id_token_hint", params.idTokenHint);
  url.searchParams.set("post_logout_redirect_uri", params.postLogoutRedirectUri);
  url.searchParams.set("client_id", params.clientId);
  return url.toString();
}
