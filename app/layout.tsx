import type { Metadata } from "next";
import { Inter, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import "./flashpoint.css";

// Same families as flashpoint.ai: Newsreader for headlines, Inter for text, Plus Jakarta Sans for buttons.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const newsreader = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-newsreader", display: "swap" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  title: "Channel Check: what management said vs what customers say",
  description: "Enter a ticker. Build a free data pack from SEC filings, list management's customer claims, and check them with real customers.",
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable} ${jakarta.variable}`}>
      <body>{children}</body>
    </html>
  );
}
