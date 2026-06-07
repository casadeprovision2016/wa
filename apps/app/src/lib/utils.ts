import { twMerge } from "tailwind-merge";

export type ClassValue = string | number | null | undefined | false | ClassValue[];

export function cn(...inputs: ClassValue[]): string {
  const out: string[] = [];
  for (const value of inputs) {
    if (!value) continue;
    if (typeof value === "string" || typeof value === "number") {
      out.push(String(value));
    } else if (Array.isArray(value)) {
      const inner = cn(...value);
      if (inner) out.push(inner);
    }
  }
  return twMerge(out.join(" "));
}

const dateFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dateTimeFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const numberFmt = new Intl.NumberFormat("pt-BR");

export function formatDate(d: Date | string | number): string {
  return dateFmt.format(new Date(d));
}

export function formatDateTime(d: Date | string | number): string {
  return dateTimeFmt.format(new Date(d));
}

export function formatNumber(n: number): string {
  return numberFmt.format(n);
}

export function initials(name: string | undefined | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("");
}
