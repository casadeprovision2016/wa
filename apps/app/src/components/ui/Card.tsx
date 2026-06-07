import { type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  as?: "div" | "article" | "section";
};

export function Card({ className, as: As = "div", children, ...rest }: CardProps) {
  return (
    <As
      className={cn(
        "bg-paper-elev border border-line rounded-xs",
        "shadow-[0_1px_0_var(--color-line),0_0_0_1px_var(--color-line-soft)]",
        className,
      )}
      {...rest}
    >
      {children}
    </As>
  );
}

export function CardHeader({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("px-5 py-4 border-b border-line", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardBody({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("px-5 py-4", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardFooter({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("px-5 py-3 border-t border-line text-ink-mute text-[13px]", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardTitle({ children, eyebrow }: { children: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <h3 className="font-display text-[20px] leading-tight tracking-tight text-ink">
        {children}
      </h3>
    </div>
  );
}
