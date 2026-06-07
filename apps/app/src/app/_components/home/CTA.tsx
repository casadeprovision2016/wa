import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export function CTA({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="border-t border-line py-20 sm:py-28">
      <div className="grid grid-cols-12 gap-6 items-end">
        <div className="col-span-12 lg:col-span-8 flex flex-col gap-4">
          <span className="eyebrow text-ink-mute">Comece agora</span>
          <h2
            className="font-display text-display-md text-ink"
            style={{ fontVariationSettings: "'opsz' 96" }}
          >
            Sua primeira campanha leva menos tempo que este parágrafo.
          </h2>
        </div>
        <div className="col-span-12 lg:col-span-4 flex lg:justify-end">
          <Link
            href={signedIn ? "/dashboard" : "/sign-in"}
            className="inline-flex h-12 px-5 items-center gap-2 bg-ink text-paper border border-ink hover:bg-ink-soft text-[15px] font-medium"
          >
            {signedIn ? "Ir para o painel" : "Entrar"}
            <ArrowUpRight size={16} strokeWidth={1.5} />
          </Link>
        </div>
      </div>
    </section>
  );
}
