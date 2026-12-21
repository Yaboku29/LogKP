import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LogKP — Catatan Kerja Praktik",
  description: "Logbook Kerja Praktik mahasiswa yang rapi, sederhana, dan mudah dibawa.",
  applicationName: "LogKP",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "LogKP",
  },
};

export const viewport: Viewport = {
  themeColor: "#EAECEF",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
