"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, UserCircle2, Menu, X, LayoutDashboard, Megaphone, Settings } from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeProvider";
import { initials, cn } from "@/lib/utils";
import { signOutAction } from "@/lib/auth/actions";
import type { AuthUser } from "@/types/auth";

type TopbarProps = {
  user: AuthUser;
  title?: string;
  eyebrow?: string;
};

const NAV = [
  { href: "/dashboard", label: "Painel", Icon: LayoutDashboard },
  { href: "/campaigns", label: "Campanhas", Icon: Megaphone },
  { href: "/settings", label: "Configurações", Icon: Settings },
];

export function Topbar({ user, title, eyebrow }: TopbarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const name = user.name ?? user.username ?? user.email ?? "Usuário";

  return (
    <>
      <header className="h-16 sticky top-0 z-30 border-b border-line bg-paper/80 backdrop-blur-md flex items-center px-6 gap-4">
        <button
          type="button"
          className="md:hidden h-9 w-9 flex items-center justify-center text-ink-soft hover:text-ink border border-line rounded-xs"
          onClick={() => setIsOpen(true)}
          aria-label="Menu"
        >
          <Menu size={18} strokeWidth={1.5} />
        </button>

        <div className="flex flex-col leading-tight min-w-0">
          {eyebrow && <span className="eyebrow text-ink-faint">{eyebrow}</span>}
          <h1 className="font-display text-[18px] tracking-tight text-ink truncate">
            {title ?? "Painel"}
          </h1>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          <div className="hidden sm:inline-flex h-9 px-3 items-center gap-2 border border-line rounded-xs">
            <span
              aria-hidden
              className="grid place-items-center h-6 w-6 bg-ink text-paper text-[10px] font-medium tracking-wide"
            >
              {initials(name)}
            </span>
            <span className="text-[13px] text-ink leading-none">{name}</span>
          </div>
          <Link
            href="/settings"
            className="h-9 w-9 inline-flex items-center justify-center text-ink-soft hover:text-ink border border-transparent hover:border-line rounded-xs"
            aria-label="Meu perfil"
          >
            <UserCircle2 size={16} strokeWidth={1.5} />
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="h-9 w-9 inline-flex items-center justify-center text-ink-soft hover:text-ink border border-transparent hover:border-line rounded-xs"
              aria-label="Sair"
            >
              <LogOut size={16} strokeWidth={1.5} />
            </button>
          </form>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      {isOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-ink/20 backdrop-blur-sm"
            onClick={() => setIsOpen(false)}
          />
          <aside className="absolute top-0 left-0 bottom-0 w-64 bg-paper border-r border-line flex flex-col shadow-xl animate-in slide-in-from-left duration-200">
            <div className="h-16 px-5 flex items-center justify-between border-b border-line">
              <span className="font-display text-[19px] tracking-tight text-ink">
                Cotai
              </span>
              <button
                onClick={() => setIsOpen(false)}
                className="h-8 w-8 flex items-center justify-center text-ink-soft"
              >
                <X size={18} strokeWidth={1.5} />
              </button>
            </div>
            <nav className="px-3 py-4 flex-1">
              <span className="eyebrow px-2 mb-2 block text-ink-faint">
                Navegação
              </span>
              <ul className="flex flex-col gap-0.5">
                {NAV.map(({ href, label, Icon }) => {
                  const active = pathname === href || pathname.startsWith(href + "/");
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        onClick={() => setIsOpen(false)}
                        className={cn(
                          "flex items-center gap-2.5 h-10 px-2.5 rounded-xs text-[14px] font-body transition-colors",
                          active
                            ? "bg-[color-mix(in_srgb,var(--color-ink)_7%,transparent)] text-ink"
                            : "text-ink-soft hover:bg-[color-mix(in_srgb,var(--color-ink)_4%,transparent)] hover:text-ink",
                        )}
                      >
                        <Icon size={16} strokeWidth={1.5} />
                        <span>{label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className="px-5 py-4 border-t border-line">
              <p className="text-[11px] text-ink-faint leading-relaxed">
                Logado como <span className="text-ink-soft font-medium">{user.username}</span>
              </p>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
