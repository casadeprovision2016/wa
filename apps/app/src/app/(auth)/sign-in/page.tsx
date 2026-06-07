import { Suspense } from "react";
import Link from "next/link";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { ThemeToggle } from "@/components/layout/ThemeProvider";
import { getCurrentUser } from "@/lib/auth/server";
import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { SignInForm } from "./SignInForm";

export const metadata = { title: "Entrar" };

type Props = {
  searchParams: Promise<{
    next?: string;
    error?: string;
    registered?: string;
    reset?: string;
  }>;
};

const ERROR_COPY: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  rate_limited: "Muitas tentativas. Tente novamente em alguns instantes.",
  auth_unavailable: "Serviço de autenticação indisponível. Tente novamente.",
  auth_failed: "Falha no login. Tente novamente.",
};

export default function SignInPage({ searchParams }: Props) {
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
        <Suspense fallback={<div className="w-full max-w-[420px] h-96 animate-pulse bg-paper-elev border border-line" />}>
          <SignInContent searchParams={searchParams} />
        </Suspense>
      </main>
      <PublicFooter />
    </div>
  );
}

async function SignInContent({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string;
    error?: string;
    registered?: string;
    reset?: string;
  }>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (user) {
    const next =
      params.next && params.next.startsWith("/") && !params.next.startsWith("//")
        ? params.next
        : publicEnv.POST_LOGIN_REDIRECT;
    redirect(next);
  }
  const next = params.next ?? "";
  const errorCopy = params.error ? (ERROR_COPY[params.error] ?? null) : null;
  const flash = params.registered ? "registered" : params.reset ? "reset" : null;

  return (
    <div className="w-full max-w-[420px] flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <span className="eyebrow text-ink-mute">Acesso</span>
        <h1
          className="font-display text-[40px] leading-[1.02] tracking-tight text-ink"
          style={{ fontVariationSettings: "'opsz' 144" }}
        >
          Entre na sua
          <br />
          <em className="italic text-accent">conta</em>.
        </h1>
        <p className="text-[14px] text-ink-soft leading-relaxed">
          Use seu e-mail e senha ou entre via Single Sign-On. Suas
          credenciais nunca passam por esta aplicação.
        </p>
      </div>

      <SignInForm
        next={next}
        initialError={errorCopy}
        flash={flash}
      />

      <p className="text-[12px] text-ink-faint text-center">
        Problemas com o login? Fale com o administrador do realm.
      </p>
    </div>
  );
}
