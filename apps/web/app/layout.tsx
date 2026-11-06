import type { Metadata, Viewport } from "next";
import { Figtree, Young_Serif } from "next/font/google";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });
const youngSerif = Young_Serif({ subsets: ["latin"], weight: "400", variable: "--font-young-serif", display: "swap" });

export const metadata: Metadata = {
  title: "Prism · Visual Learning Copilot",
  description: "Photograph a diagram, a board or a page of notes and learn it three ways: simulate it, listen to it, revise it.",
  icons: { icon: "/images/logo.jpg" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#faf6ec" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${figtree.variable} ${youngSerif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
