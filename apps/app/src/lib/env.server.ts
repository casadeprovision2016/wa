type ServerEnv = {
  SESSION_SECRET: string;
  NODE_ENV: "development" | "production" | "test";
};

function readEnv(key: string, fallback?: string): string {
  const v = process.env[key];
  if (v && v.length > 0) return v;
  if (fallback !== undefined) return fallback;
  throw new Error(`Missing required environment variable: ${key}`);
}

export const env: ServerEnv = {
  SESSION_SECRET: readEnv(
    "SESSION_SECRET",
    "dev-only-insecure-session-secret-change-me",
  ),
  NODE_ENV: (process.env.NODE_ENV as ServerEnv["NODE_ENV"]) ?? "development",
};
