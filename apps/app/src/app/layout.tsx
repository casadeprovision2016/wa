import type { Metadata } from "next";
import { display, body, mono } from "@/styles/fonts";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Cotai Campaigns",
    template: "%s · Cotai Campaigns",
  },
  description:
    "Plataforma multi-tenant de mensageria para WhatsApp, Telegram e WA Unofficial.",
  applicationName: "Cotai Campaigns",
  authors: [{ name: "Cotai" }],
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  ),
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="pt-BR"
      className={`${display.variable} ${body.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-paper text-ink antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
