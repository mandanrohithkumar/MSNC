import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AmbientBackground } from "@/components/ambient-background";
import { PortalProvider } from "@/lib/portal-store";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "MSN Communication & MeeSeva Services Portal",
  description:
    "Unified role-based GovTech citizen service portal for MeeSeva departments, online utilities, document locker, payments, operator task desk, and admin oversight.",
  icons: {
    icon: "/msn-logo.jpg",
    apple: "/msn-logo.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Noto+Sans+Telugu:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <PortalProvider>
          <AmbientBackground />
          {children}
        </PortalProvider>
      </body>
    </html>
  );
}
