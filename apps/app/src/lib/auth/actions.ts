"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { credentialsApi } from "@/lib/api/credentials";
import { setSessionCookie, clearSessionCookie, userFromIdToken, readSession } from "@/lib/auth/session";
import { decodeJwtPayload, buildEndSessionUrl, getDiscovery } from "@/lib/auth/oidc";
import { publicEnv } from "@/lib/env";
import type { AuthSession } from "@/types/auth";

export type AuthFormState = {
  error: string | null;
  success: boolean;
};

const ERROR_COPY: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  rate_limited: "Muitas tentativas. Tente novamente em alguns instantes.",
  auth_unavailable: "Serviço de autenticação indisponível. Tente novamente.",
  auth_failed: "Falha no login. Tente novamente.",
  email_in_use: "Este e-mail já está cadastrado.",
  missing_fields: "Preencha todos os campos.",
  register_failed: "Não foi possível criar a conta. Tente novamente.",
};

function safeNext(next: string | null | undefined): string {
  const raw = next && next.trim() ? next : publicEnv.POST_LOGIN_REDIRECT;
  return raw.startsWith("/") && !raw.startsWith("//") ? raw : publicEnv.POST_LOGIN_REDIRECT;
}

function errorCopy(code: string): string {
  return ERROR_COPY[code] ?? "Não foi possível concluir a operação. Tente novamente.";
}

function errorCodeForStatus(status: number): string {
  switch (status) {
    case 401:
      return "invalid_credentials";
    case 409:
      return "email_in_use";
    case 429:
      return "rate_limited";
    case 503:
      return "auth_unavailable";
    default:
      return "auth_failed";
  }
}

async function originHeader(): Promise<string | null> {
  try {
    const h = await headers();
    const proto = h.get("x-forwarded-proto") ?? "https";
    const host = h.get("x-forwarded-host") ?? h.get("host");
    return host ? `${proto}://${host}` : null;
  } catch {
    return null;
  }
}

// ── login (e-mail + senha) ────────────────────────────────────────────────

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? ""));

  if (!email || !password) {
    return { error: "E-mail e senha são obrigatórios.", success: false };
  }

  try {
    const bundle = await credentialsApi.login(email, password);
    const claims = bundle.id_token
      ? (decodeJwtPayload<Record<string, unknown>>(bundle.id_token) ?? {})
      : {};
    const session: AuthSession = {
      user: userFromIdToken(claims),
      accessToken: bundle.access_token,
      refreshToken: bundle.refresh_token ?? null,
      idToken: bundle.id_token ?? null,
      expiresAt: Date.now() + bundle.expires_in * 1000,
    };
    await setSessionCookie(session);
  } catch (e) {
    const code = credentialsApi.isError(e) ? errorCodeForStatus(e.status) : "auth_unavailable";
    return { error: errorCopy(code), success: false };
  }

  redirect(next);
}

// ── register ─────────────────────────────────────────────────────────────

export async function registerAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();

  if (!email || !name) {
    return { error: "Preencha todos os campos.", success: false };
  }

  try {
    await credentialsApi.register(email, name);
  } catch (e) {
    const code = credentialsApi.isError(e) ? errorCodeForStatus(e.status) : "auth_unavailable";
    return { error: errorCopy(code), success: false };
  }

  redirect(`/check-email?reason=register&email=${encodeURIComponent(email)}`);
}

// ── forgot-password ──────────────────────────────────────────────────────

export async function forgotPasswordAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) {
    return { error: "Informe seu e-mail.", success: false };
  }

  try {
    await credentialsApi.forgotPassword(email);
  } catch {
    // Nunca revelamos o status de Keycloak: o redirect abaixo trata
    // ambos os casos (sucesso e falha) da mesma forma.
  }

  redirect(`/check-email?reason=reset&email=${encodeURIComponent(email)}`);
}

// ── sign-out (RP-initiated logout) ───────────────────────────────────────

export async function signOutAction(): Promise<void> {
  const session = await readSession();
  await clearSessionCookie();

  if (!session?.idToken) {
    redirect("/");
  }

  // Tentamos terminar a sessão no Keycloak; em caso de falha
  // (e.g. broker indisponível), caímos de volta para a home.
  let endSessionUrl: string | null = null;
  try {
    const discovery = await getDiscovery();
    const appUrl = publicEnv.APP_URL || (await originHeader()) || publicEnv.APP_URL;
    const postLogoutRedirectUri = `${appUrl.replace(/\/$/, "")}/`;
    endSessionUrl = buildEndSessionUrl({
      endSessionEndpoint: discovery.end_session_endpoint,
      idTokenHint: session.idToken,
      postLogoutRedirectUri,
      clientId: publicEnv.OIDC_CLIENT_ID,
    });
  } catch {
    redirect("/");
  }

  redirect(endSessionUrl);
}
