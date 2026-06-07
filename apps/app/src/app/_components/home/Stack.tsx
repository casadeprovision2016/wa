import Link from "next/link";

const STACK_ITEMS: ReadonlyArray<{ k: string; v: string }> = [
  { k: "Frontend", v: "Next.js 16 · React 19 · Tailwind 4" },
  { k: "Backend", v: "FastAPI · Celery · Pydantic v2" },
  { k: "Auth", v: "Keycloak 26 (OIDC + PKCE)" },
  { k: "Edge", v: "Traefik v3 · TLS 1.3 · ForwardAuth" },
  { k: "Storage", v: "PostgreSQL 14 · Redis 8.6" },
  { k: "Observability", v: "Prometheus · OpenTelemetry · structlog" },
];

export function Stack() {
  return (
    <section id="stack" className="border-t border-line py-16 sm:py-24">
      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-4 flex flex-col gap-3">
          <span className="eyebrow text-ink-mute">Stack</span>
          <h2 className="font-display text-display-md text-ink">
            Escolhas conservadoras. Resultado agressivo.
          </h2>
          <p className="text-[14px] text-ink-soft max-w-sm">
            Toda dependência é justificada no{" "}
            <Link
              href="/docs"
              className="underline decoration-line underline-offset-4 hover:decoration-ink"
            >
              docs/architecture
            </Link>
            . Nada de abstrações mirabolantes.
          </p>
        </div>
        <dl className="col-span-12 lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-px bg-line border border-line">
          {STACK_ITEMS.map(({ k, v }) => (
            <div key={k} className="bg-paper p-5 flex flex-col gap-1">
              <dt className="eyebrow text-ink-faint">{k}</dt>
              <dd className="font-mono text-[13px] text-ink leading-relaxed">
                {v}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
