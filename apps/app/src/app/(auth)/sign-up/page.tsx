import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { ThemeToggle } from "@/components/layout/ThemeProvider";
import { getCurrentUser } from "@/lib/auth/server";
import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { SignUpForm } from "./SignUpForm";

export const metadata = { title: "Criar conta" };

type Props = {
  searchParams: Promise<{ email?: string; error?: string }>;
};

const ERROR_COPY: Record<string, string> = {
  email_in_use: "Este e-mail já está cadastrado. Tente entrar ou redefina sua senha.",
  missing_fields: "Preencha todos os campos.",
  register_failed: "Não foi possível criar a conta. Tente novamente.",
  auth_unavailable: "Serviço de autenticação indisponível. Tente novamente.",
};

export default function SignUpPage({ searchParams }: Props) {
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
          <SignUpContent searchParams={searchParams} />
        </Suspense>
      </main>
      <PublicFooter />
    </div>
  );
}

async function SignUpContent({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string }>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(publicEnv.POST_LOGIN_REDIRECT);

  const errorCopy = params.error ? (ERROR_COPY[params.error] ?? null) : null;

  return (
    <div className="w-full max-w-[420px] flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <Link
          href="/sign-in"
          className="inline-flex items-center gap-1.5 text-[12px] text-ink-mute hover:text-ink w-fit"
        >
          <ArrowLeft size={12} strokeWidth={1.5} />
          Voltar para o login
        </Link>
        <span className="eyebrow text-ink-mute">Nova conta</span>
        <h1
          className="font-display text-[40px] leading-[1.02] tracking-tight text-ink"
          style={{ fontVariationSettings: "'opsz' 144" }}
        >
          Crie sua
          <br />
          <em className="italic text-accent">conta</em>.
        </h1>
        <p className="text-[14px] text-ink-soft leading-relaxed">
          Informe seu nome e e-mail. Enviaremos um link para você ativar a
          conta e definir sua senha.
        </p>
      </div>

      <SignUpForm
        initialEmail={params.email}
        initialError={errorCopy}
      />
    </div>
  );
}
