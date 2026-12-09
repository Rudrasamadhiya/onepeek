import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import Footer from "@/components/Footer";
import Nav from "@/components/Nav";
import SmoothScroll from "@/components/SmoothScroll";
import Spotlight from "@/components/Spotlight";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["500", "700", "800"], variable: "--font-display" });
const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  metadataBase: new URL("https://rudrasamadhiya.github.io/onepeek/"),
  title: { default: "onepeek: your whole React Native app in one HTML file", template: "%s · onepeek" },
  description:
    "One command turns any React Native or Expo app into a single offline HTML file: the real screens and animations, sign-in skipped, real data replayed, and a 3D map of every screen. No install, no APK, no AI.",
  openGraph: { title: "onepeek", description: "Your whole React Native or Expo app in one HTML file. Send it; they tap through it.", type: "website" },
};

export const viewport: Viewport = { themeColor: "#0d0c0b", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${geist.variable} ${mono.variable}`}>
      <body suppressHydrationWarning>
        <SmoothScroll>
          <a className="skip" href="#main">Skip to content</a>
          <Spotlight />
          <Nav />
          <main id="main">{children}</main>
          <Footer />
        </SmoothScroll>
      </body>
    </html>
  );
}
