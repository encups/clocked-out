import type { Metadata, Viewport } from "next";
import { ServiceWorker } from "@/components/service-worker";
import "./globals.css";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Clocked Out: terrible for productivity, great for morale", template: "%s | Clocked Out" },
  description: "One quick game a day, scored against your friends and coworkers. Play today's assignment free, no account needed.",
  applicationName: "Clocked Out",
  appleWebApp: { capable: true, title: "Clocked Out", statusBarStyle: "black-translucent" },
  openGraph: { title: "Clocked Out", description: "Terrible for productivity. Great for morale.", siteName: "Clocked Out", type: "website" },
};
export const viewport: Viewport = { themeColor: "#171717", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/fonts/anton.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/barlow-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
