"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";

type Theme = "light" | "dark";
const STORAGE_KEY = "campaigns-theme";
const QUERY = "(prefers-color-scheme: dark)";

function readStored(): Theme | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia(QUERY).matches ? "dark" : "light";
}

function currentTheme(): Theme {
  return readStored() ?? systemTheme();
}

function subscribe(cb: () => void): () => void {
  const mql = window.matchMedia(QUERY);
  const onChange = () => cb();
  mql.addEventListener("change", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    mql.removeEventListener("change", onChange);
    window.removeEventListener("storage", onChange);
  };
}

function getServerSnapshot(): Theme {
  return "light";
}

function apply(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(subscribe, currentTheme, getServerSnapshot);
  const applied = useRef<string | null>(null);

  useEffect(() => {
    if (applied.current !== theme) {
      apply(theme);
      applied.current = theme;
    }
  }, [theme]);

  return <>{children}</>;
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, currentTheme, getServerSnapshot);

  const toggle = useCallback(() => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    localStorage.setItem(STORAGE_KEY, next);
    apply(next);
    window.dispatchEvent(new StorageEvent("storage", { key: STORAGE_KEY }));
  }, [theme]);

  const isDark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Tema claro" : "Tema escuro"}
      className="h-9 w-9 inline-flex items-center justify-center border border-line rounded-xs text-ink-soft hover:border-ink hover:text-ink transition-colors duration-(--duration-fast) ease-(--ease-out-quint)"
    >
      {isDark ? (
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
      ) : (
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
    </button>
  );
}
