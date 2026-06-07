import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "ghost" | "outline" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 font-body font-medium tracking-tight " +
  "transition-[background-color,border-color,color,transform] duration-(--duration-fast) " +
  "ease-(--ease-out-quint) select-none whitespace-nowrap " +
  "focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-2 " +
  "disabled:opacity-50 disabled:pointer-events-none";

const variants: Record<Variant, string> = {
  primary:
    "bg-ink text-paper border border-ink " +
    "hover:bg-ink-soft hover:border-ink-soft",
  ghost:
    "bg-transparent text-ink border border-transparent " +
    "hover:bg-[color-mix(in_srgb,var(--color-ink)_6%,transparent)]",
  outline:
    "bg-transparent text-ink border border-line " +
    "hover:border-ink hover:bg-[color-mix(in_srgb,var(--color-ink)_4%,transparent)]",
  danger:
    "bg-accent text-accent-ink border border-accent " +
    "hover:brightness-110",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-5 text-[15px]",
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { className, variant = "primary", size = "md", type = "button", ...rest },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(base, variants[variant], sizes[size], className)}
        {...rest}
      />
    );
  },
);
