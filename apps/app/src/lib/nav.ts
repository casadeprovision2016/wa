import { LayoutDashboard, Megaphone, Settings, type LucideIcon } from "lucide-react";

export type PrimaryNavItem = {
  href: string;
  label: string;
  Icon: LucideIcon;
};

export const PRIMARY_NAV: ReadonlyArray<PrimaryNavItem> = [
  { href: "/dashboard", label: "Painel", Icon: LayoutDashboard },
  { href: "/campaigns", label: "Campanhas", Icon: Megaphone },
  { href: "/settings", label: "Configurações", Icon: Settings },
];
