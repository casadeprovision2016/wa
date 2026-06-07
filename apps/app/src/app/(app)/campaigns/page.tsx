import { Suspense } from "react";
import Link from "next/link";
import { Construction, Plus } from "lucide-react";
import { Topbar } from "@/components/layout/Topbar";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { getCurrentUser } from "@/lib/auth/server";
import { listCampaigns } from "@/lib/dal/campaigns";
import type { Campaign } from "@/lib/api/campaigns";
import { formatDateTime, formatNumber } from "@/lib/utils";

export const metadata = { title: "Campanhas" };

const STATUS_LABEL: Record<Campaign["status"], string> = {
  draft: "Rascunho",
  scheduled: "Agendada",
  running: "Em envio",
  paused: "Pausada",
  completed: "Concluída",
};

const CHANNEL_LABEL: Record<Campaign["channel"], string> = {
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  "wa-unofficial": "WA Unofficial",
};

const CAMPAIGN_STATUS_TONE: Record<
  Campaign["status"],
  React.ComponentProps<typeof Badge>["tone"]
> = {
  draft: "neutral",
  scheduled: "warn",
  running: "ok",
  paused: "warn",
  completed: "neutral",
};

export default function CampaignsPage() {
  return (
    <>
      <Suspense fallback={<div className="h-16 sticky top-0 border-b border-line bg-paper/80 backdrop-blur-md" />}>
        <TopbarWithUser />
      </Suspense>
      <main className="flex-1 px-6 py-8 max-w-[1200px] w-full">
        <Card>
          <CardHeader className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Construction size={18} strokeWidth={1.5} className="text-ink-soft" />
              <CardTitle eyebrow="WIP">CRUD de campanhas em construção</CardTitle>
            </div>
            <Badge tone="warn" dot>
              Aguardando /api/campaigns
            </Badge>
          </CardHeader>
          <CardBody>
            <p className="text-[14px] text-ink-soft leading-relaxed max-w-prose">
              O backend ainda não expõe os endpoints{" "}
              <code className="font-mono text-ink">/api/campaigns</code> — esta
              página lê do mock client e mostra a forma final do editor. Os
              formulários de criação, agendamento e segmentação viram
              disponíveis assim que o recurso FastAPI for publicado.
            </p>
          </CardBody>
        </Card>

        <div className="mt-8 flex items-end justify-between">
          <div className="flex flex-col gap-1">
            <span className="eyebrow text-ink-mute">Lista</span>
            <Suspense fallback={<div className="h-8 w-32 bg-paper-elev animate-pulse" />}>
              <CampaignCount />
            </Suspense>
          </div>
          <Button
            variant="primary"
            disabled
            className="opacity-50 cursor-not-allowed"
          >
            <Plus size={16} strokeWidth={1.5} />
            Nova campanha
          </Button>
        </div>

        <Suspense fallback={<div className="mt-4 h-64 border border-line bg-paper-elev animate-pulse" />}>
          <CampaignList />
        </Suspense>

        <p className="mt-6 text-[12px] text-ink-faint">
          <Link href="/dashboard" className="hover:text-ink">
            ← Voltar ao painel
          </Link>
        </p>
      </main>
    </>
  );
}

async function TopbarWithUser() {
  const user = await getCurrentUser();
  if (!user) return <div className="h-16 sticky top-0 border-b border-line bg-paper/80 backdrop-blur-md" />;
  return <Topbar user={user} eyebrow="Mensageria" title="Campanhas" />;
}

async function CampaignCount() {
  const campaigns = await listCampaigns();
  return (
    <h2 className="font-display text-[22px] tracking-tight">
      {campaigns.length} campanha{campaigns.length === 1 ? "" : "s"}
    </h2>
  );
}

async function CampaignList() {
  const campaigns = await listCampaigns();
  return (
    <ul className="mt-4 border border-line bg-paper-elev">
      {campaigns.map((c, i) => (
        <li
          key={c.id}
          className={
            "grid grid-cols-12 items-center gap-4 px-5 py-4 " +
            (i > 0 ? "border-t border-line " : "") +
            "hover:bg-[color-mix(in_srgb,var(--color-ink)_3%,transparent)]"
          }
        >
          <div className="col-span-12 md:col-span-5 flex flex-col">
            <span className="font-medium text-ink text-[15px]">{c.name}</span>
            <span className="text-[12px] text-ink-mute font-mono">{c.id}</span>
          </div>
          <div className="col-span-6 md:col-span-2 text-[13px] text-ink-soft">
            {CHANNEL_LABEL[c.channel]}
          </div>
          <div className="col-span-6 md:col-span-2">
            <Badge tone={CAMPAIGN_STATUS_TONE[c.status]} dot>
              {STATUS_LABEL[c.status]}
            </Badge>
          </div>
          <div className="col-span-6 md:col-span-1 text-right text-[13px] tabular-nums text-ink-soft">
            {formatNumber(c.sent)} / {formatNumber(c.audience)}
          </div>
          <div className="col-span-6 md:col-span-2 text-right text-[12px] text-ink-mute">
            {formatDateTime(c.createdAt)}
          </div>
        </li>
      ))}
    </ul>
  );
}
