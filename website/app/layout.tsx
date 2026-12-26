import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const title = "SourceCheck: check your citations and claims in Claude";
const description =
  "A free Claude plugin that checks whether your references are real, whether cited papers say what you claim, and whether quotes and links are right. Evidence for every finding, no AI score.";

export const metadata: Metadata = {
  metadataBase: new URL("https://sourcecheck.pages.dev"),
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "SourceCheck",
    title: "SourceCheck: are your sources real, and do they say what you claim?",
    description:
      "A free Claude plugin that checks references, claims, quotes and links, with the evidence for every finding.",
    images: [{ url: "/og.png", width: 1280, height: 720, alt: "SourceCheck" }],
  },
  twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
};

export const viewport: Viewport = { themeColor: "#0b1120" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
      <body className="min-h-full font-sans">
        {children}
        {/* Launchbase visitor reports. Records nothing until the visitor selects Allow. */}
        <Script
          src="https://launchbase-analytics.suryanshuverma42.workers.dev/tracker.js"
          crossOrigin="anonymous"
        />
      </body>
    </html>
  );
}
