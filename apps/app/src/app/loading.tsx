import Link from "next/link";

export default function Loading() {
  return (
    <div className="paper-mesh min-h-screen flex flex-col">
      <header className="border-b border-line bg-paper/80 backdrop-blur-md">
        <div className="mx-auto max-w-[1200px] px-6 h-16 flex items-center justify-between">
          <Link href="/" className="font-display text-[20px] tracking-tight">
            Cotai Campaigns
          </Link>
        </div>
      </header>
      <main className="flex-1 mx-auto max-w-[1200px] w-full px-6 py-12">
        <div className="h-10 w-64 bg-paper-elev animate-pulse" />
        <div className="mt-6 h-40 bg-paper-elev animate-pulse border border-line" />
        <div className="mt-4 h-40 bg-paper-elev animate-pulse border border-line" />
      </main>
    </div>
  );
}
