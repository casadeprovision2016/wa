import { Suspense } from "react";
import Link from "next/link";
import { MailCheck, MailX } from "lucide-react";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { ThemeToggle } from "@/components/layout/ThemeProvider";

export const metadata = { title: "Verifique seu e-mail" };

type Props = {
  searchParams: Promise<{ reason?: string; email?: string }>;
};

const COPY: Record<string, { title: string; body: string }> = {
  register: {
    title: "Confirme seu e-mail",
    body: "Enviamos um link para ativar sua conta e definir sua senha. O link expira em 1 hora.",
  },
  reset: {
    title: "Verifique seu e-mail",
    body: "Se o endereço estiver cadastrado, você receberá um link para redefinir sua senha.",
  },
};

export default function CheckEmailPage({ searchParams }: Props) {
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
          <CheckEmailContent searchParams={searchParams} />
        </Suspense>
      </main>
      <PublicFooter />
    </div>
  );
}

async function CheckEmailContent({ searchParams }: { searchParams: Promise<{ reason?: string; email?: string }> }) {
  const params = await searchParams;
  const reason = params.reason ?? "register";
  const copy = COPY[reason] ?? COPY.register;
  const isReset = reason === "reset";
  const isDev = process.env.NODE_ENV !== "production";

  return (
    <div className="w-full max-w-[480px] flex flex-col gap-8">
      <div className="flex flex-col items-center text-center gap-4">
        <span className="grid place-items-center h-12 w-12 bg-ink text-paper">
          {isReset ? <MailX size={20} strokeWidth={1.5} /> : <MailCheck size={20} strokeWidth={1.5} />}
        </span>
        <div className="flex flex-col gap-2">
          <span className="eyebrow text-ink-mute">Quase lá</span>
          <h1
            className="font-display text-[36px] leading-[1.05] tracking-tight text-ink"
            style={{ fontVariationSettings: "'opsz' 144" }}
          >
            {copy.title}.
          </h1>
          <p className="text-[14px] text-ink-soft leading-relaxed max-w-[360px]">
            {copy.body}
          </p>
          {params.email && (
            <p className="text-[12px] text-ink-mute font-mono">
              {params.email}
            </p>
          )}
        </div>
      </div>

      <div className="border border-line bg-paper-elev p-6 flex flex-col gap-4">
        <p className="text-[12px] text-ink-mute leading-relaxed">
          Não recebeu? Verifique a pasta de spam. O link expira em{" "}
          {isReset ? "30 minutos" : "1 hora"} e só pode ser usado uma vez.
        </p>
        <div className="flex flex-col gap-2 text-[12px]">
          <Link
            href="/sign-in"
            className="text-ink underline underline-offset-4 hover:no-underline"
          >
            Voltar para o login
          </Link>
          {!isReset && (
            <Link
              href="/sign-up"
              className="text-ink-mute hover:text-ink"
            >
              Tentar com outro e-mail
            </Link>
          )}
        </div>
      </div>

      {isDev && (
        <div className="border border-line border-dashed bg-paper-elev p-4 flex flex-col gap-2 text-[12px]">
          <span className="eyebrow text-ink-mute">Modo desenvolvimento</span>
          <p className="text-ink-soft">
            Os e-mails saem pelo <strong>Mailpit</strong> (não são
            entregues em inboxs reais).
          </p>
          <a
            href="https://mail.localhost"
            target="_blank"
            rel="noreferrer"
            className="text-ink underline underline-offset-4 hover:no-underline font-mono"
          >
            Abrir https://mail.localhost →
          </a>
        </div>
      )}
    </div>
  );
}
