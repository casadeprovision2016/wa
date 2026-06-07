import { type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Tone = "neutral" | "ok" | "warn" | "err" | "accent";

const tones: Record<Tone, string> = {
  neutral: "bg-[color-mix(in_srgb,var(--color-ink)_6%,transparent)] text-ink-soft",
  ok: "bg-[color-mix(in_srgb,var(--color-ok)_14%,transparent)] text-[color-mix(in_srgb,var(--color-ok)_85%,var(--color-ink))]",
  warn: "bg-[color-mix(in_srgb,var(--color-warn)_16%,transparent)] text-[color-mix(in_srgb,var(--color-warn)_85%,var(--color-ink))]",
  err: "bg-[color-mix(in_srgb,var(--color-err)_14%,transparent)] text-[color-mix(in_srgb,var(--color-err)_85%,var(--color-ink))]",
  accent: "bg-accent text-accent-ink",
};

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: Tone;
  dot?: boolean;
};

export function Badge({
  className,
  tone = "neutral",
  dot = false,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2 py-0.5",
        "text-[11px] font-medium tracking-[0.06em] uppercase",
        "rounded-xs",
        tones[tone],
        className,
      )}
      {...rest}
    >
      {dot && (
        <span
          aria-hidden
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            tone === "ok" && "bg-ok",
            tone === "warn" && "bg-warn",
            tone === "err" && "bg-err",
            tone === "accent" && "bg-accent-ink",
            tone === "neutral" && "bg-ink-soft",
          )}
        />
      )}
      {children}
    </span>
  );
}
