function readOptional(key: string, fallback = ""): string {
  return process.env[key] ?? fallback;
}

export const publicEnv = {
  API_URL: readOptional("NEXT_PUBLIC_API_URL", "http://localhost:8000"),
  OIDC_ISSUER: readOptional(
    "NEXT_PUBLIC_OIDC_ISSUER",
    "https://auth.localhost/realms/campaigns",
  ),
  OIDC_CLIENT_ID: readOptional(
    "NEXT_PUBLIC_OIDC_CLIENT_ID",
    "campaigns-frontend",
  ),
  POST_LOGIN_REDIRECT: readOptional(
    "NEXT_PUBLIC_POST_LOGIN_REDIRECT",
    "/dashboard",
  ),
  APP_URL: readOptional("NEXT_PUBLIC_APP_URL", "http://localhost:3000"),
};
