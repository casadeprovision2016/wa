import { apiFetch } from "@/lib/api/client";

export type Campaign = {
  id: string;
  name: string;
  channel: "whatsapp" | "telegram" | "wa-unofficial";
  status: "draft" | "scheduled" | "running" | "paused" | "completed";
  audience: number;
  sent: number;
  delivered: number;
  read: number;
  createdAt: string;
  scheduledFor: string | null;
};

export type CampaignKpi = {
  totalCampaigns: number;
  activeNow: number;
  messagesLast24h: number;
  deliveryRate: number;
  trend: { day: string; count: number }[];
};

export async function fetchCampaigns(accessToken?: string): Promise<Campaign[]> {
  return apiFetch<Campaign[]>("/api/campaigns", { accessToken });
}

export async function fetchKpi(accessToken?: string): Promise<CampaignKpi> {
  return apiFetch<CampaignKpi>("/api/kpi", { accessToken });
}
