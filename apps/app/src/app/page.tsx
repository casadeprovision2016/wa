import { Suspense } from "react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { getCurrentUser } from "@/lib/auth/server";
import { CTA } from "./_components/home/CTA";
import { FeatureGrid } from "./_components/home/FeatureGrid";
import { Hero } from "./_components/home/Hero";
import { Stack } from "./_components/home/Stack";

export const metadata = {
  title: "Cotai Campaigns — Mensageria transacional",
  description:
    "Campanhas de WhatsApp, Telegram e WA Unofficial com SSO, auditoria ponta a ponta e infraestrutura reproduzível.",
};

export default function HomePage() {
  return (
    <div className="paper-mesh min-h-screen">
      <Suspense fallback={<div className="h-16 border-b border-line bg-paper/80" />}>
        <HeaderWithUser />
      </Suspense>
      <main className="mx-auto max-w-[1200px] px-6">
        <Suspense fallback={<div className="py-24 animate-pulse h-96 bg-paper-elev" />}>
          <HeroWithUser />
        </Suspense>
        <FeatureGrid />
        <Stack />
        <Suspense fallback={<div className="py-24 animate-pulse h-48 bg-paper-elev" />}>
          <CTAWithUser />
        </Suspense>
      </main>
      <PublicFooter />
    </div>
  );
}

async function HeaderWithUser() {
  const user = await getCurrentUser();
  return <PublicHeader signedIn={!!user} />;
}

async function HeroWithUser() {
  const user = await getCurrentUser();
  return <Hero signedIn={!!user} />;
}

async function CTAWithUser() {
  const user = await getCurrentUser();
  return <CTA signedIn={!!user} />;
}
