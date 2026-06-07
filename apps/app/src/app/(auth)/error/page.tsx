import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { ThemeToggle } from "@/components/layout/ThemeProvider";

export const metadata = { title: "Erro de autenticação" };

const REASONS: Record<string, string> = {
  state_mismatch: "O parâmetro `state` do OIDC não confere. Possível CSRF.",
  nonce_mismatch: "O `nonce` do ID Token não confere com o esperado.",
  missing_code_or_state: "Faltaram parâmetros na resposta do provedor.",
  missing_pkce_state: "Cookies de PKCE/state expiraram antes do callback.",
  invalid_id_token: "O ID Token recebido é inválido ou está sem `sub`.",
  oidc_access_denied: "O usuário (ou o provedor) cancelou o login.",
};

type Props = {
  searchParams: Promise<{ reason?: string }>;
};

export default function AuthErrorPage({ searchParams }: Props) {
  return (
    <div className="paper-mesh min-h-screen flex flex-col">
      <header className="border-b border-line">
        <div className="mx-auto max-w-[1200px] px-6 h-16 flex items-center justify-between">
          <Link href="/" className="font-display text-[20px] tracking-tight">
            Cotai Campaigns
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main className="flex-1 grid place-items-center px-6 py-16">
        <Suspense fallback={<div className="w-full max-w-[480px] h-64 animate-pulse bg-paper-elev border border-line" />}>
          <ErrorContent searchParams={searchParams} />
        </Suspense>
      </main>
      <PublicFooter />
    </div>
  );
}

async function ErrorContent({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const params = await searchParams;
  const reason = params.reason ?? "unknown";
  const description =
    REASONS[reason] ??
    (reason.startsWith("exchange_failed:")
      ? "Falha ao trocar o `code` por tokens no Keycloak."
      : "Erro desconhecido no fluxo OIDC.");
  
  return (
    <div className="w-full max-w-[480px] flex flex-col gap-6">
      <div className="flex items-start gap-3">
        <span className="grid place-items-center h-10 w-10 border border-[color-mix(in_srgb,var(--color-err)_45%,transparent)] text-err">
          <AlertTriangle size={18} strokeWidth={1.5} />
        </span>
        <div>
          <span className="eyebrow text-err">Erro de autenticação</span>
          <h1
            className="font-display text-[32px] leading-[1.05] tracking-tight text-ink mt-1"
            style={{ fontVariationSettings: "'opsz' 96" }}
          >
            Não foi possível
            <br />
            <em className="italic">concluir o login</em>.
          </h1>
        </div>
      </div>
      <div className="border border-line bg-paper-elev p-5 flex flex-col gap-3">
        <span className="eyebrow text-ink-mute">Detalhe</span>
        <p className="text-[14px] text-ink-soft leading-relaxed">
          {description}
        </p>
        <code className="block font-mono text-[12px] text-ink-mute bg-paper border border-line px-2.5 py-2">
          reason: {reason}
        </code>
      </div>
      <div className="flex items-center gap-3">
        <Link
          href="/sign-in"
          className="inline-flex h-11 px-4 items-center bg-ink text-paper border border-ink hover:bg-ink-soft text-[14px] font-medium"
        >
          Tentar novamente
        </Link>
        <Link
          href="/"
          className="inline-flex h-11 px-4 items-center border border-line text-ink hover:border-ink text-[14px] font-medium"
        >
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}
