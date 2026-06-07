import { Sidebar } from "@/components/layout/Sidebar";

export default function AppGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col bg-paper">{children}</div>
    </div>
  );
}
