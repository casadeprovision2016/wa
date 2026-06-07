type CellTone = "ink" | "paper";

export function HeroDiagram() {
  return (
    <div className="relative w-full max-w-md aspect-[5/6]">
      <div className="absolute inset-0 grid grid-cols-3 grid-rows-4 gap-3">
        <Cell label="Browser" sub="Next.js 16" tone="ink" />
        <Cell label="Edge" sub="Traefik v3" tone="paper" middle />
        <Cell label="SSO" sub="Keycloak 26" tone="paper" />
        <Cell label="API" sub="FastAPI" tone="ink" middle />
        <Cell label="Cache" sub="Redis 8" tone="paper" middle />
        <Cell label="Queue" sub="Celery" tone="paper" />
        <Cell label="DB" sub="Postgres 14" tone="ink" middle />
        <Cell label="WhatsApp" sub="Meta Cloud" tone="paper" middle />
        <Cell label="Telegram" sub="Bot API" tone="paper" />
        <Cell label="WA-u" sub="Unofficial" tone="ink" middle />
        <Cell label="Events" sub="webhook ✓" tone="paper" middle />
        <Cell label="Audit" sub="X-Auth-*" tone="paper" />
      </div>
    </div>
  );
}

function Cell({
  label,
  sub,
  tone,
  middle,
}: {
  label: string;
  sub: string;
  tone: CellTone;
  middle?: boolean;
}) {
  const isInk = tone === "ink";
  return (
    <div
      className={
        "border border-line p-2.5 flex flex-col justify-between " +
        (isInk ? "bg-ink text-paper" : "bg-paper text-ink") +
        (middle ? " translate-y-3" : "")
      }
    >
      <span className="eyebrow opacity-80">{label}</span>
      <span className="text-[12px] opacity-90">{sub}</span>
    </div>
  );
}
