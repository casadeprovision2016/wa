import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type DividerProps = {
  label?: ReactNode;
  className?: string;
} & HTMLAttributes<HTMLDivElement>;

export function Divider({ label, className, ...rest }: DividerProps) {
  if (!label) {
    return <hr className={cn("border-line", className)} {...rest} />;
  }
  return (
    <div
      className={cn("flex items-center gap-3 text-ink-faint", className)}
      {...rest}
    >
      <span className="rule flex-1" />
      <span className="eyebrow text-ink-mute">{label}</span>
      <span className="rule flex-1" />
    </div>
  );
}
