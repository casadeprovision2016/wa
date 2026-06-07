export default function AppLoading() {
  return (
    <div className="paper-mesh min-h-screen">
      <main className="mx-auto max-w-[1200px] w-full px-6 py-12">
        <div className="h-10 w-72 bg-paper-elev animate-pulse" />
        <div className="mt-3 h-4 w-96 bg-paper-elev animate-pulse" />
        <div className="mt-10 grid gap-4">
          <div className="h-32 bg-paper-elev animate-pulse border border-line" />
          <div className="h-32 bg-paper-elev animate-pulse border border-line" />
          <div className="h-32 bg-paper-elev animate-pulse border border-line" />
        </div>
      </main>
    </div>
  );
}
