"use client";

import { cn } from "@/lib/utils";
import { STRENGTH_LABELS, passwordStrengthScore } from "@/lib/validators";

type Props = {
  value: string;
  className?: string;
};

/**
 * Medidor de força de senha — puramente sugestivo. NUNCA bloqueia submit.
 * Cor neutra em todos os níveis (sem vermelho/verde) para não vazar info
 * sobre regras.
 */
export function StrengthMeter({ value, className }: Props) {
  const score = passwordStrengthScore(value);
  const segments = 4;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex gap-1.5" aria-hidden>
        {Array.from({ length: segments }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "h-[3px] flex-1 rounded-full transition-colors duration-(--duration-fast)",
              i < score ? "bg-ink-soft" : "bg-line",
            )}
          />
        ))}
      </div>
      <p
        className="text-[12px] text-ink-mute"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {value ? `Força: ${STRENGTH_LABELS[score]}` : "Mínimo 12 caracteres."}
      </p>
    </div>
  );
}
