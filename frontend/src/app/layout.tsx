import type { Metadata } from "next";
import { JetBrains_Mono } from "next/font/google";
import "@fontsource/allo/400.css";
import "@fontsource/allo/500.css";
import "@fontsource/allo/600.css";
import "@fontsource/allo/700.css";
import "@fontsource/cinzel/600.css";
import "./globals.css";

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Path of Mastery — PoE 2 Build Workspace",
  description:
    "Local-first Path of Exile 2 build workspace with PoB2 & Mobalytics import, interactive passive tree, deterministic item DPS parser, and live wiki grounding.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${jetbrainsMono.variable}`}
    >
      <body className="bg-[#000000] font-sans text-[#e4e4e9] antialiased selection:bg-[#38383f]/40 selection:text-[#f5f5f7]">
        {children}
      </body>
    </html>
  );
}
