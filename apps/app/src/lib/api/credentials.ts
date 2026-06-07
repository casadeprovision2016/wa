import "server-only";
import { publicEnv } from "@/lib/env";

export type CredentialsApiErrorBody = {
  detail?: { code?: string; message?: string };
};

export type CredentialsError = Error & {
  status: number;
  code: string;
};

class CredentialsApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, body: unknown) {
    const code =
      (typeof body === "object" &&
        body !== null &&
        "detail" in body &&
        typeof (body as CredentialsApiErrorBody).detail?.code === "string" &&
        (body as CredentialsApiErrorBody).detail!.code) ||
      "unknown_error";
    super(`credentials_api_${status}_${code}`);
    this.name = "CredentialsApiError";
    this.status = status;
    this.code = code;
  }
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const url = new URL(path, publicEnv.API_URL).toString();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (res.status === 204) return undefined as T;
  let parsed: unknown = null;
  try {
    parsed = await res.json();
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    throw new CredentialsApiError(res.status, parsed);
  }
  return parsed as T;
}

export type LoginResponse = {
  ok: true;
  expires_in: number;
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  token_type: string;
};
export type RegisterResponse = { ok: true; user_id: string };

export const credentialsApi = {
  login: (email: string, password: string) =>
    postJson<LoginResponse>("/auth/login", { email, password }),

  register: (email: string, name: string) =>
    postJson<RegisterResponse>("/auth/register", { email, name }),

  forgotPassword: (email: string) =>
    postJson<void>("/auth/forgot-password", { email }),

  isError: (e: unknown): e is CredentialsApiError =>
    e instanceof CredentialsApiError,
};
