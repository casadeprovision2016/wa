import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { readSession } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env";
import { refreshTokens, getDiscovery, decodeJwtPayload } from "@/lib/auth/oidc";
import { setSessionCookie, clearSessionCookie, userFromIdToken } from "@/lib/auth/session";
import type { AuthSession, AuthUser } from "@/types/auth";

export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const session = await getSessionWithRefresh();
  return session?.user ?? null;
});

export const getSession = cache(async (): Promise<AuthSession | null> => {
  return getSessionWithRefresh();
});

async function getSessionWithRefresh(): Promise<AuthSession | null> {
  let session = await readSession();
  if (!session) return null;
  if (Date.now() < session.expiresAt - 30_000) return session;
  if (!session.refreshToken) {
    await clearSessionCookie();
    return null;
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
    const expiresAt = Date.now() + refreshed.expires_in * 1000;
    session = {
      user: userFromIdToken(claims),
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token ?? session.refreshToken,
      idToken: refreshed.id_token ?? session.idToken,
      expiresAt,
    };
    await setSessionCookie(session);
    return session;
  } catch {
    await clearSessionCookie();
    return null;
  }
}

export async function requireUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }
  return user;
}

export async function requireSession(): Promise<AuthSession> {
  const session = await getSession();
  if (!session) {
    redirect("/sign-in");
  }
  return session;
}
