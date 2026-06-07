"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error("[global-error]", error);
  }, [error]);

  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-paper text-ink antialiased">
        <div className="paper-mesh min-h-screen grid place-items-center px-6 py-16">
          <div className="w-full max-w-[480px] flex flex-col gap-6">
            <div className="flex items-start gap-3">
              <span className="grid place-items-center h-10 w-10 border border-[color-mix(in_srgb,var(--color-err)_45%,transparent)] text-err">
                <AlertTriangle size={18} strokeWidth={1.5} />
              </span>
              <div>
                <span className="eyebrow text-err">Erro inesperado</span>
                <h1
                  className="font-display text-[32px] leading-[1.05] tracking-tight text-ink mt-1"
                  style={{ fontVariationSettings: "'opsz' 96" }}
                >
                  Algo deu
                  <br />
                  <em className="italic">muito errado</em>.
                </h1>
              </div>
            </div>
            <p className="text-[14px] text-ink-soft leading-relaxed">
              A aplicação encontrou um erro crítico. Você pode tentar
              recarregar o segmento ou voltar ao início.
            </p>
            {error.digest && (
              <code className="block font-mono text-[12px] text-ink-mute bg-paper-elev border border-line px-2.5 py-2">
                digest: {error.digest}
              </code>
            )}
            <div className="flex items-center gap-3">
              <button
                onClick={unstable_retry}
                className="inline-flex h-11 px-4 items-center bg-ink text-paper border border-ink hover:bg-ink-soft text-[14px] font-medium"
              >
                Tentar novamente
              </button>
              <Link
                href="/"
                className="inline-flex h-11 px-4 items-center border border-line text-ink hover:border-ink text-[14px] font-medium"
              >
                Voltar ao início
              </Link>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
