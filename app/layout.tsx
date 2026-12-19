import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegistration } from "@/features/storefront/customer/components/ServiceWorkerRegistration";
import { storefrontTitle } from "@/features/storefront/lib/data/brand";
import { storefrontOrigin } from "@/features/storefront/lib/data/origin";
import { Antonio, Geist, Geist_Mono } from "next/font/google";
import "./sportsbook.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Storefront display and price numerals.
const antonio = Antonio({
  variable: "--font-antonio",
  subsets: ["latin"],
  weight: ["600", "700"],
});

/** Fallback title and share details carry the operator's brand name; pages set their own titles. */
export async function generateMetadata(): Promise<Metadata> {
  const name = await storefrontTitle();
  const description = "Live and upcoming prices, bet slip, wallet and safer-play controls.";
  return {
    metadataBase: new URL(await storefrontOrigin()),
    title: name,
    description,
    openGraph: { title: name, description, siteName: name, type: "website" },
    twitter: { card: "summary_large_image", title: name, description },
    // Installed web app (home screen) on iPhone and Android.
    applicationName: name,
    appleWebApp: { capable: true, title: name, statusBarStyle: "black" },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  themeColor: "#0b1f3a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={antonio.variable}>
      <head>
        <link href="/favicon.svg" rel="icon" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
