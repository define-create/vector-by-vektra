import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { Geist } from "next/font/google";
import { Providers } from "./providers";
import TestSiteStrip, { TEST_STRIP_HEIGHT } from "@/components/TestSiteStrip";
import { environment } from "@/lib/environment";
import "./globals.css";

const geist = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Vector by Vektra",
  description: "Pickleball rating and trajectory tracking",
  // Outside production, keep search engines out. Production is unchanged.
  ...(environment.allowIndexing ? {} : { robots: { index: false, follow: false } }),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const strip = environment.showTestStrip;
  return (
    <html
      lang="en"
      className="dark"
      style={strip ? ({ "--test-strip-height": TEST_STRIP_HEIGHT } as CSSProperties) : undefined}
    >
      <body className={`${geist.variable} antialiased bg-zinc-950 text-zinc-50`}>
        {strip && <TestSiteStrip />}
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
