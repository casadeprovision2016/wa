import "server-only";
import { cache } from "react";
import { getSession } from "@/lib/auth/server";
import { fetchCampaigns, fetchKpi, type Campaign, type CampaignKpi } from "@/lib/api/campaigns";

const MOCK_CAMPAIGNS: Campaign[] = [
  {
    id: "cmp_01",
    name: "Onboarding · novos clientes",
    channel: "whatsapp",
    status: "running",
    audience: 1280,
    sent: 964,
    delivered: 951,
    read: 742,
    createdAt: "2026-06-04T10:12:00Z",
    scheduledFor: null,
  },
  {
    id: "cmp_02",
    name: "Recall · carrinho 7d",
    channel: "whatsapp",
    status: "scheduled",
    audience: 432,
    sent: 0,
    delivered: 0,
    read: 0,
    createdAt: "2026-06-05T18:00:00Z",
    scheduledFor: "2026-06-09T13:00:00Z",
  },
  {
    id: "cmp_03",
    name: "Confirmação de pedido",
    channel: "telegram",
    status: "running",
    audience: 5400,
    sent: 2104,
    delivered: 2087,
    read: 1810,
    createdAt: "2026-06-06T08:20:00Z",
    scheduledFor: null,
  },
  {
    id: "cmp_04",
    name: "Pesquisa NPS — Q2",
    channel: "wa-unofficial",
    status: "paused",
    audience: 800,
    sent: 220,
    delivered: 198,
    read: 110,
    createdAt: "2026-06-02T15:00:00Z",
    scheduledFor: null,
  },
  {
    id: "cmp_05",
    name: "Lançamento · produto Y",
    channel: "whatsapp",
    status: "completed",
    audience: 2200,
    sent: 2200,
    delivered: 2180,
    read: 1760,
    createdAt: "2026-05-28T09:00:00Z",
    scheduledFor: null,
  },
];

const MOCK_KPI: CampaignKpi = {
  totalCampaigns: 5,
  activeNow: 2,
  messagesLast24h: 3218,
  deliveryRate: 0.984,
  trend: [
    { day: "Seg", count: 410 },
    { day: "Ter", count: 520 },
    { day: "Qua", count: 480 },
    { day: "Qui", count: 612 },
    { day: "Sex", count: 720 },
    { day: "Sáb", count: 290 },
    { day: "Dom", count: 186 },
  ],
};

// `cache` do React memoiza por request. Combinado com o fato de que
// `getSession()` também é memoizado via cache em lib/auth/server.ts,
// múltiplos awaits na mesma renderização custam uma única chamada de rede.
export const listCampaigns = cache(async (): Promise<Campaign[]> => {
  const session = await getSession();
  try {
    return await fetchCampaigns(session?.accessToken);
  } catch {
    if (process.env.NODE_ENV !== "production") return MOCK_CAMPAIGNS;
    throw new Error("upstream_unavailable");
  }
});

export const getKpi = cache(async (): Promise<CampaignKpi> => {
  const session = await getSession();
  try {
    return await fetchKpi(session?.accessToken);
  } catch {
    if (process.env.NODE_ENV !== "production") return MOCK_KPI;
    throw new Error("upstream_unavailable");
  }
});
