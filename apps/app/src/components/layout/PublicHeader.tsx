import Link from "next/link";
import { ThemeToggle } from "@/components/layout/ThemeProvider";
import { cn } from "@/lib/utils";

type PublicHeaderProps = {
  signedIn?: boolean;
};

export function PublicHeader({ signedIn = false }: PublicHeaderProps) {
  return (
    <header
      className={cn(
        "border-b border-line bg-paper/80 backdrop-blur-md",
        "sticky top-0 z-40",
      )}
    >
      <div className="mx-auto max-w-[1200px] px-6 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 group">
          <Logomark />
          <span className="font-display text-[20px] tracking-tight text-ink">
            Cotai Campaigns
          </span>
        </Link>
        <nav className="flex items-center gap-1">
          <Link
            href="/#features"
            className="hidden sm:inline-flex h-9 px-3 items-center text-[14px] text-ink-soft hover:text-ink"
          >
            Recursos
          </Link>
          <Link
            href="/#stack"
            className="hidden sm:inline-flex h-9 px-3 items-center text-[14px] text-ink-soft hover:text-ink"
          >
            Stack
          </Link>
          <ThemeToggle />
          {signedIn ? (
            <Link
              href="/dashboard"
              className="ml-2 inline-flex h-9 px-4 items-center bg-ink text-paper text-[14px] font-medium border border-ink hover:bg-ink-soft transition-colors"
            >
              Abrir app
            </Link>
          ) : (
            <Link
              href="/sign-in"
              className="ml-2 inline-flex h-9 px-4 items-center bg-ink text-paper text-[14px] font-medium border border-ink hover:bg-ink-soft transition-colors"
            >
              Entrar
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

function Logomark() {
  return (
    <span
      aria-hidden
      className="grid place-items-center h-7 w-7 bg-ink text-paper"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 7h12M3 12h18M3 17h9" />
      </svg>
    </span>
  );
}
