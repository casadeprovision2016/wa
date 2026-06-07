import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { HeroDiagram } from "./HeroDiagram";

export function Hero({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="pt-16 pb-20 sm:pt-24 sm:pb-28 grid grid-cols-12 gap-6">
      <div className="col-span-12 lg:col-span-7 flex flex-col gap-6">
        <span className="eyebrow reveal reveal-d-1">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent mr-2 -translate-y-0.5" />
          v0.1 — Acesso antecipado
        </span>
        <h1
          className="font-display text-display-lg text-ink reveal reveal-d-2"
          style={{ fontVariationSettings: "'opsz' 144" }}
        >
          Mensageria transacional
          <br />
          para times que{" "}
          <em className="italic text-accent">
            precisam de escala
          </em>
          .
        </h1>
        <p className="text-body-lg text-ink-soft max-w-prose reveal reveal-d-3">
          Campanhas de WhatsApp, Telegram e WA Unofficial com SSO, auditoria
          ponta a ponta e infraestrutura reproduzível. Sem CSV. Sem vendor
          lock-in.
        </p>
        <div className="flex flex-wrap items-center gap-3 reveal reveal-d-4">
          <Link
            href={signedIn ? "/dashboard" : "/sign-in"}
            className="inline-flex h-12 px-5 items-center gap-2 bg-ink text-paper border border-ink hover:bg-ink-soft text-[15px] font-medium"
          >
            {signedIn ? "Abrir painel" : "Entrar com Keycloak"}
            <ArrowUpRight size={16} strokeWidth={1.5} />
          </Link>
          <Link
            href="#stack"
            className="inline-flex h-12 px-5 items-center gap-2 border border-line text-ink hover:border-ink text-[15px] font-medium"
          >
            Ver arquitetura
          </Link>
        </div>
        <dl className="mt-6 grid grid-cols-3 max-w-lg gap-0 border-t border-line reveal reveal-d-5">
          <Stat label="Canais" value="3" detail="WA · Telegram · WA-u" />
          <Stat label="Latência p50" value="< 1ms" detail="cache hit" middle />
          <Stat label="Auth" value="OIDC" detail="Keycloak + PKCE" />
        </dl>
      </div>

      <div className="hidden lg:flex col-span-5 items-center justify-center">
        <HeroDiagram />
      </div>
    </section>
  );
}

function Stat({
  label,
  value,
  detail,
  middle,
}: {
  label: string;
  value: string;
  detail: string;
  middle?: boolean;
}) {
  return (
    <div
      className={
        "py-4 " + (middle ? "border-x border-line px-4" : "pr-4")
      }
    >
      <dt className="eyebrow text-ink-faint">{label}</dt>
      <dd className="mt-1 font-display text-[28px] tracking-tight text-ink leading-none">
        {value}
      </dd>
      <p className="mt-1 text-[12px] text-ink-mute">{detail}</p>
    </div>
  );
}
