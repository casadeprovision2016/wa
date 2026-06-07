import Link from "next/link";
import { ArrowUpRight, Inbox, LineChart, ShieldCheck, Workflow, type LucideIcon } from "lucide-react";

type Feature = {
  Icon: LucideIcon;
  eyebrow: string;
  title: string;
  body: string;
};

const FEATURES: Feature[] = [
  {
    Icon: ShieldCheck,
    eyebrow: "Segurança",
    title: "OIDC + ForwardAuth em 3 camadas",
    body: "Verificação local de JWT com cache Redis, fallback para introspecção. Tokens de curta duração, refresh rotativo, e headers X-Auth-* propagados pela rede interna.",
  },
  {
    Icon: Workflow,
    eyebrow: "Webhooks",
    title: "Validação HMAC constante",
    body: "Asssignatures de Meta, Telegram e WA Unofficial validadas em tempo constante. Eventos enfileirados no Celery para processamento assíncrono.",
  },
  {
    Icon: LineChart,
    eyebrow: "Observabilidade",
    title: "Métricas + tracing nativo",
    body: "Prometheus no FastAPI e Traefik, OpenTelemetry OTLP gRPC para traces, e logs JSON estruturados. Health checks não escondem falhas.",
  },
  {
    Icon: Inbox,
    eyebrow: "DX",
    title: "Ambientes reprodutíveis",
    body: "Compose, secrets por arquivo, e Make targets para o ciclo local. Keycloak com realm importado pronto para desenvolvimento de SSO.",
  },
];

export function FeatureGrid() {
  return (
    <section id="features" className="border-t border-line py-16 sm:py-24">
      <div className="flex items-end justify-between mb-10">
        <div className="flex flex-col gap-2">
          <span className="eyebrow text-ink-mute">Recursos</span>
          <h2 className="font-display text-display-md text-ink max-w-xl">
            Tudo o que a operação precisa, nada do que não precisa.
          </h2>
        </div>
        <Link
          href="/docs"
          className="hidden sm:inline-flex items-center gap-1.5 text-[13px] text-ink-soft hover:text-ink"
        >
          Documentação
          <ArrowUpRight size={14} strokeWidth={1.5} />
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-line border border-line">
        {FEATURES.map(({ Icon, eyebrow, title, body }) => (
          <article
            key={title}
            className="bg-paper p-7 flex flex-col gap-3 min-h-[220px]"
          >
            <Icon size={20} strokeWidth={1.5} className="text-ink-soft" />
            <span className="eyebrow text-ink-mute">{eyebrow}</span>
            <h3 className="font-display text-[22px] leading-tight tracking-tight text-ink">
              {title}
            </h3>
            <p className="text-[14px] text-ink-soft leading-relaxed">{body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
