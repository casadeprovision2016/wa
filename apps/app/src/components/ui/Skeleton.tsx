import { cn } from "@/lib/utils";

type SkeletonProps = {
  className?: string;
  width?: string | number;
  height?: string | number;
};

export function Skeleton({ className, width, height }: SkeletonProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "block bg-[color-mix(in_srgb,var(--color-ink)_7%,transparent)]",
        "animate-pulse",
        className,
      )}
      style={{ width, height }}
    />
  );
}
