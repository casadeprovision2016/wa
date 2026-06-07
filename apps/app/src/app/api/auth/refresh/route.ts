import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/session";
import { getDiscovery, refreshTokens, decodeJwtPayload } from "@/lib/auth/oidc";
import { publicEnv } from "@/lib/env";
import { setSessionCookie, userFromIdToken } from "@/lib/auth/session";

export async function GET(): Promise<Response> {
  const session = await readSession();
  if (!session?.refreshToken) {
    return NextResponse.json({ ok: false, reason: "no_refresh_token" }, { status: 401 });
  }
  try {
    const discovery = await getDiscovery();
    const refreshed = await refreshTokens({
      tokenEndpoint: discovery.token_endpoint,
      clientId: publicEnv.OIDC_CLIENT_ID,
      refreshToken: session.refreshToken,
    });
    const claims = refreshed.id_token
      ? decodeJwtPayload<Record<string, unknown>>(refreshed.id_token) ?? {}
      : {};
    const next = {
      user: userFromIdToken(claims),
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token ?? session.refreshToken,
      idToken: refreshed.id_token ?? session.idToken,
      expiresAt: Date.now() + refreshed.expires_in * 1000,
    };
    await setSessionCookie(next);
    return NextResponse.json({ ok: true, expiresAt: next.expiresAt });
  } catch (err) {
    return NextResponse.json(
      { ok: false, reason: err instanceof Error ? err.message : "unknown" },
      { status: 502 },
    );
  }
}
