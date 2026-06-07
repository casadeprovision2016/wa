import { Suspense } from "react";
import {
  ArrowUpRight,
  Clock3,
  Inbox,
  PlayCircle,
  Send,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Topbar } from "@/components/layout/Topbar";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Divider } from "@/components/ui/Divider";
import { getCurrentUser } from "@/lib/auth/server";
import { getKpi, listCampaigns } from "@/lib/dal/campaigns";
import type { Campaign } from "@/lib/api/campaigns";
import { formatDate, formatNumber } from "@/lib/utils";

export const metadata = { title: "Painel" };

const STATUS_TONE: Record<
  Campaign["status"],
  React.ComponentProps<typeof Badge>["tone"]
> = {
  draft: "neutral",
  scheduled: "warn",
  running: "ok",
  paused: "warn",
  completed: "neutral",
};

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

export default function DashboardPage() {
  return (
    <>
      <Suspense fallback={<div className="h-16 sticky top-0 border-b border-line bg-paper/80 backdrop-blur-md" />}>
        <TopbarWithUser />
      </Suspense>
      <main className="flex-1 px-6 py-8 max-w-[1200px] w-full">
        <Suspense fallback={<div className="h-[140px] animate-pulse bg-paper-elev border border-line" />}>
          <KpiGrid />
        </Suspense>

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Suspense fallback={<div className="lg:col-span-2 h-64 animate-pulse bg-paper-elev border border-line" />}>
            <VolumeChart />
          </Suspense>

          <Card>
            <CardHeader>
              <CardTitle eyebrow="Saúde">Canais</CardTitle>
            </CardHeader>
            <CardBody className="flex flex-col gap-3">
              <ChannelRow
                label="WhatsApp"
                detail="Meta Cloud API · 0 erros"
                tone="ok"
              />
              <Divider />
              <ChannelRow
                label="Telegram"
                detail="Bot API · 0 erros"
                tone="ok"
              />
              <Divider />
              <ChannelRow
                label="WA Unofficial"
                detail="Em homologação · 1 alerta"
                tone="warn"
              />
            </CardBody>
          </Card>
        </div>

        <div className="mt-8">
          <Suspense fallback={<div className="h-40 animate-pulse bg-paper-elev border border-line" />}>
            <RecentCampaigns />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function TopbarWithUser() {
  const user = await getCurrentUser();
  if (!user) return <div className="h-16 sticky top-0 border-b border-line bg-paper/80 backdrop-blur-md" />;
  return (
    <Topbar
      user={user}
      eyebrow="Visão geral"
      title={`Olá, ${user.name?.split(" ")[0] ?? user.username}.`}
    />
  );
}

async function KpiGrid() {
  const kpi = await getKpi();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-line border border-line">
      <KpiCell
        eyebrow="Campanhas"
        value={formatNumber(kpi.totalCampaigns)}
        delta="+2 esta semana"
        Icon={Send}
      />
      <KpiCell
        eyebrow="Ativas agora"
        value={formatNumber(kpi.activeNow)}
        delta="2 canais simultâneos"
        Icon={PlayCircle}
      />
      <KpiCell
        eyebrow="Mensagens · 24h"
        value={formatNumber(kpi.messagesLast24h)}
        delta="+12% vs ontem"
        Icon={TrendingUp}
        accent
      />
      <KpiCell
        eyebrow="Taxa de entrega"
        value={`${(kpi.deliveryRate * 100).toFixed(1)}%`}
        delta="estável"
        Icon={Inbox}
      />
    </div>
  );
}

async function VolumeChart() {
  const kpi = await getKpi();
  const trendMax = Math.max(...kpi.trend.map((t) => t.count), 1);
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <div className="flex items-end justify-between">
          <CardTitle eyebrow="Volume">
            Mensagens nos últimos 7 dias
          </CardTitle>
          <span className="text-[12px] text-ink-mute">
            total {formatNumber(kpi.trend.reduce((a, b) => a + b.count, 0))}
          </span>
        </div>
      </CardHeader>
      <CardBody>
        <div className="flex items-end gap-3 h-40">
          {kpi.trend.map((d) => {
            const h = Math.max(6, (d.count / trendMax) * 100);
            return (
              <div
                key={d.day}
                className="flex-1 flex flex-col items-center gap-2"
              >
                <span className="text-[11px] text-ink-mute">
                  {formatNumber(d.count)}
                </span>
                <div
                  className="w-full bg-[color-mix(in_srgb,var(--color-ink)_85%,transparent)]"
                  style={{ height: `${h}%` }}
                />
                <span className="eyebrow text-ink-faint">{d.day}</span>
              </div>
            );
          })}
        </div>
      </CardBody>
    </Card>
  );
}

async function RecentCampaigns() {
  const campaigns = await listCampaigns();
  const recent = campaigns.slice(0, 4);
  return (
    <>
      <div className="flex items-end justify-between mb-4">
        <div className="flex flex-col gap-1">
          <span className="eyebrow text-ink-mute">Recentes</span>
          <h2 className="font-display text-[22px] tracking-tight">
            Últimas campanhas
          </h2>
        </div>
        <Link
          href="/campaigns"
          className="inline-flex items-center gap-1 text-[13px] text-ink-soft hover:text-ink"
        >
          Ver todas
          <ArrowUpRight size={14} strokeWidth={1.5} />
        </Link>
      </div>
      <div className="border border-line bg-paper-elev overflow-x-auto">
        <table className="w-full text-[14px]" aria-label="Campanhas recentes">
          <thead>
            <tr className="text-ink-faint text-left">
              <Th>Nome</Th>
              <Th>Canal</Th>
              <Th>Status</Th>
              <Th className="text-right">Audiência</Th>
              <Th className="text-right">Enviadas</Th>
              <Th className="text-right">Entregues</Th>
              <Th>Criada</Th>
            </tr>
          </thead>
          <tbody>
            {recent.map((c) => (
              <tr
                key={c.id}
                className="border-t border-line hover:bg-[color-mix(in_srgb,var(--color-ink)_3%,transparent)]"
              >
                <Td>
                  <span className="font-medium text-ink">{c.name}</span>
                </Td>
                <Td>
                  <span className="text-ink-soft">
                    {CHANNEL_LABEL[c.channel]}
                  </span>
                </Td>
                <Td>
                  <Badge tone={STATUS_TONE[c.status]} dot>
                    {STATUS_LABEL[c.status]}
                  </Badge>
                </Td>
                <Td className="text-right tabular-nums">
                  {formatNumber(c.audience)}
                </Td>
                <Td className="text-right tabular-nums">
                  {formatNumber(c.sent)}
                </Td>
                <Td className="text-right tabular-nums">
                  {formatNumber(c.delivered)}
                </Td>
                <Td>
                  <span className="text-ink-mute text-[13px]">
                    {formatDate(c.createdAt)}
                  </span>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Th({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <th
      className={
        "eyebrow px-4 py-3 font-medium " +
        (className ?? "")
      }
    >
      {children}
    </th>
  );
}

function Td({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <td className={"px-4 py-3 " + className}>{children}</td>;
}

function KpiCell({
  eyebrow,
  value,
  delta,
  Icon,
  accent,
}: {
  eyebrow: string;
  value: string;
  delta: string;
  Icon: LucideIcon;
  accent?: boolean;
}) {
  return (
    <div className="bg-paper p-5 flex flex-col gap-3 min-h-[140px]">
      <div className="flex items-center justify-between">
        <span className="eyebrow text-ink-mute">{eyebrow}</span>
        <Icon
          size={14}
          strokeWidth={1.5}
          className={accent ? "text-accent" : "text-ink-mute"}
        />
      </div>
      <span
        className={
          "font-display text-[36px] leading-none tracking-tight " +
          (accent ? "text-accent" : "text-ink")
        }
        style={{ fontVariationSettings: "'opsz' 96" }}
      >
        {value}
      </span>
      <span className="text-[12px] text-ink-mute inline-flex items-center gap-1.5">
        <Clock3 size={11} strokeWidth={1.5} />
        {delta}
      </span>
    </div>
  );
}

function ChannelRow({
  label,
  detail,
  tone,
}: {
  label: string;
  detail: string;
  tone: "ok" | "warn" | "err";
}) {
  const dot =
    tone === "ok" ? "bg-ok" : tone === "warn" ? "bg-warn" : "bg-err";
  const statusLabel = tone === "ok" ? "Operacional" : tone === "warn" ? "Aviso" : "Erro";
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex flex-col">
        <span className="text-[14px] text-ink">{label}</span>
        <span className="text-[12px] text-ink-mute">{detail}</span>
      </div>
      <span
        className={"h-2 w-2 rounded-full " + dot}
      >
        <span className="sr-only">{statusLabel}</span>
      </span>
    </div>
  );
}
