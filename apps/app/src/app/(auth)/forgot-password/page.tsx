import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { ThemeToggle } from "@/components/layout/ThemeProvider";
import { getCurrentUser } from "@/lib/auth/server";
import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { ForgotForm } from "./ForgotForm";

export const metadata = { title: "Esqueci minha senha" };

type Props = {
  searchParams: Promise<{ error?: string }>;
};

const ERROR_COPY: Record<string, string> = {
  missing_email: "Informe seu e-mail.",
  auth_unavailable: "Serviço de autenticação indisponível. Tente novamente.",
};

export default function ForgotPasswordPage({ searchParams }: Props) {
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
        <Suspense fallback={<div className="w-full max-w-[420px] h-64 animate-pulse bg-paper-elev border border-line" />}>
          <ForgotContent searchParams={searchParams} />
        </Suspense>
      </main>
      <PublicFooter />
    </div>
  );
}

async function ForgotContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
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
        <span className="eyebrow text-ink-mute">Recuperação</span>
        <h1
          className="font-display text-[36px] leading-[1.05] tracking-tight text-ink"
          style={{ fontVariationSettings: "'opsz' 144" }}
        >
          Esqueceu sua
          <br />
          <em className="italic text-accent">senha</em>?
        </h1>
        <p className="text-[14px] text-ink-soft leading-relaxed">
          Informe o e-mail cadastrado. Se a conta existir, enviaremos um
          link para redefinir a senha.
        </p>
      </div>

      <ForgotForm initialError={errorCopy} />
    </div>
  );
}
