import Link from "next/link";

export function PublicFooter() {
  return (
    <footer className="border-t border-line mt-24">
      <div className="mx-auto max-w-[1200px] px-6 py-10 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6">
        <div className="flex flex-col gap-2 max-w-md">
          <span className="eyebrow text-ink-mute">Cotai Campaigns</span>
          <p className="text-[14px] text-ink-soft leading-relaxed">
            Plataforma multi-tenant de mensageria para WhatsApp, Telegram e
            WA Unofficial. Construída com Next.js 16, FastAPI e Keycloak.
          </p>
        </div>
        <div className="flex items-center gap-6 text-[13px] text-ink-mute">
          <Link href="/docs" className="hover:text-ink">
            Docs
          </Link>
          <Link href="/sign-in" className="hover:text-ink">
            Entrar
          </Link>
          <span className="text-ink-faint">v0.1 · 2026</span>
        </div>
      </div>
    </footer>
  );
}
