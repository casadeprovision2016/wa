"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import { PRIMARY_NAV } from "@/lib/nav";

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden md:flex md:w-60 lg:w-64 shrink-0 flex-col border-r border-line bg-paper">
      <div className="h-16 px-5 flex items-center gap-2.5 border-b border-line">
        <span
          aria-hidden
          className="grid place-items-center h-7 w-7 bg-ink text-paper"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 7h12M3 12h18M3 17h9" />
          </svg>
        </span>
        <span className="font-display text-[19px] tracking-tight text-ink">
          Cotai
        </span>
      </div>

      <nav className="px-3 py-4 flex-1">
        <span className="eyebrow px-2 mb-2 block text-ink-faint">
          Navegação
        </span>
        <ul className="flex flex-col gap-0.5">
          {PRIMARY_NAV.map(({ href, label, Icon }) => {
            const active = pathname === href || pathname.startsWith(href + "/");
            return (
              <li key={href}>
                <Link
                  href={href}
                  className={cn(
                    "flex items-center gap-2.5 h-9 px-2.5 rounded-xs",
                    "text-[14px] font-body",
                    "transition-colors duration-(--duration-fast) ease-(--ease-out-quint)",
                    active
                      ? "bg-[color-mix(in_srgb,var(--color-ink)_7%,transparent)] text-ink"
                      : "text-ink-soft hover:bg-[color-mix(in_srgb,var(--color-ink)_4%,transparent)] hover:text-ink",
                  )}
                >
                  <Icon size={16} strokeWidth={1.5} />
                  <span>{label}</span>
                  {active && (
                    <span
                      aria-hidden
                      className="ml-auto h-1.5 w-1.5 rounded-full bg-accent"
                    />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>

        <span className="eyebrow px-2 mt-6 mb-2 block text-ink-faint">
          Canais
        </span>
        <ul className="flex flex-col gap-0.5">
          <ChannelItem
            label="WhatsApp"
            state="ok"
            detail="Meta Cloud API"
          />
          <ChannelItem
            label="Telegram"
            state="ok"
            detail="Bot API"
          />
          <ChannelItem
            label="WA Unofficial"
            state="warn"
            detail="Em homologação"
          />
        </ul>
      </nav>

      <div className="px-5 py-4 border-t border-line">
        <p className="text-[11px] text-ink-faint leading-relaxed">
          SSO via Keycloak. Sessão criptografada (jose HS256) com refresh
          automático.
        </p>
      </div>
    </aside>
  );
}

function ChannelItem({
  label,
  state,
  detail,
}: {
  label: string;
  state: "ok" | "warn" | "err";
  detail: string;
}) {
  const dot =
    state === "ok"
      ? "bg-ok"
      : state === "warn"
        ? "bg-warn"
        : "bg-err";
  const statusLabel = state === "ok" ? "Operacional" : state === "warn" ? "Aviso" : "Erro";
  return (
    <li>
      <div className="flex items-center gap-2.5 h-9 px-2.5">
        <MessageSquare size={15} strokeWidth={1.5} className="text-ink-mute" />
        <div className="flex flex-col leading-tight">
          <span className="text-[13px] text-ink">{label}</span>
          <span className="text-[11px] text-ink-faint">{detail}</span>
        </div>
        <span
          className={cn("ml-auto h-1.5 w-1.5 rounded-full", dot)}
        >
          <span className="sr-only">{statusLabel}</span>
        </span>
      </div>
    </li>
  );
}
