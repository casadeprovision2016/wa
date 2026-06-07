import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { env } from "@/lib/env.server";
import type { AuthSession, AuthUser } from "@/types/auth";

export const SESSION_COOKIE = "campaigns_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8h

const secret = new TextEncoder().encode(env.SESSION_SECRET);

export async function encryptSession(session: AuthSession): Promise<string> {
  return new SignJWT({ ...session })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secret);
}

export async function decryptSession(
  token: string | undefined,
): Promise<AuthSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });
    const s = payload as unknown as AuthSession;
    if (!s.user?.sub || !s.accessToken) return null;
    return s;
  } catch {
    return null;
  }
}

export async function setSessionCookie(session: AuthSession): Promise<void> {
  const encrypted = await encryptSession(session);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, encrypted, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function readSession(): Promise<AuthSession | null> {
  const jar = await cookies();
  const cookie = jar.get(SESSION_COOKIE)?.value;
  return decryptSession(cookie);
}

export function userFromIdToken(payload: Record<string, unknown>): AuthUser {
  const realmAccess = payload["realm_access"] as
    | { roles?: string[] }
    | undefined;
  return {
    sub: String(payload["sub"] ?? ""),
    username: String(
      payload["preferred_username"] ??
        payload["username"] ??
        payload["sub"] ??
        "",
    ),
    email: (payload["email"] as string | undefined) ?? null,
    name: (payload["name"] as string | undefined) ?? null,
    roles: realmAccess?.roles ?? [],
  };
}
