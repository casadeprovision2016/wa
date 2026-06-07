import Link from "next/link";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { ThemeToggle } from "@/components/layout/ThemeProvider";

export default function NotFound() {
  return (
    <div className="paper-mesh min-h-screen flex flex-col">
      <header className="border-b border-line">
        <div className="mx-auto max-w-[1200px] px-6 h-16 flex items-center justify-between">
          <Link href="/" className="font-display text-[20px] tracking-tight">
            Cotai Campaigns
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main className="flex-1 grid place-items-center px-6 py-16">
        <div className="w-full max-w-[480px] flex flex-col gap-6 text-center">
          <span className="eyebrow text-ink-mute">404</span>
          <h1
            className="font-display text-[48px] leading-[1.02] tracking-tight text-ink"
            style={{ fontVariationSettings: "'opsz' 144" }}
          >
            Página
            <br />
            <em className="italic text-accent">não encontrada</em>.
          </h1>
          <p className="text-[14px] text-ink-soft leading-relaxed">
            O recurso que você procura não existe ou foi movido. Verifique a URL
            ou volte para a página inicial.
          </p>
          <div className="flex items-center justify-center gap-3 mt-2">
            <Link
              href="/"
              className="inline-flex h-11 px-4 items-center bg-ink text-paper border border-ink hover:bg-ink-soft text-[14px] font-medium"
            >
              Voltar ao início
            </Link>
            <Link
              href="/sign-in"
              className="inline-flex h-11 px-4 items-center border border-line text-ink hover:border-ink text-[14px] font-medium"
            >
              Entrar
            </Link>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
