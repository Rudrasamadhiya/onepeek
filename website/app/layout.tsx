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
  title: { default: "onepeek: your whole React Native or Flutter app in one HTML file", template: "%s · onepeek" },
  description:
    "One command turns any React Native, Expo or Flutter app into a single offline HTML file: the real screens and animations, sign-in skipped, real data replayed, and a 3D map of every screen. Share an app without an APK, TestFlight or Expo Go.",
  applicationName: "onepeek",
  keywords: ["React Native", "Expo", "share React Native app", "React Native web preview", "Expo app preview", "APK alternative", "TestFlight alternative", "Expo Go alternative", "app demo", "app prototype", "react-native-web", "expo-router", "React Navigation", "single HTML file", "offline app preview", "npx onepeek", "Flutter", "Flutter web preview", "share Flutter app"],
  authors: [{ name: "Rudrasamadhiya", url: "https://github.com/Rudrasamadhiya" }],
  creator: "Rudrasamadhiya",
  alternates: { canonical: "./" },
  robots: { index: true, follow: true },
  openGraph: {
    title: "onepeek: your whole React Native or Flutter app in one HTML file",
    description: "Run onepeek in any React Native, Expo or Flutter app. Send the one file; they tap through the real app in any browser.",
    type: "website",
    siteName: "onepeek",
    url: "./",
    images: [{ url: "og.png", width: 1200, height: 630, alt: "onepeek: your whole app in one file" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "onepeek: your whole React Native or Flutter app in one HTML file",
    description: "onepeek turns any React Native, Expo or Flutter app into one file anyone can tap through. No APK, no TestFlight.",
    images: ["og.png"],
  },
  ...(process.env.NEXT_PUBLIC_GSC ? { verification: { google: process.env.NEXT_PUBLIC_GSC } } : {}),
};

const LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "onepeek",
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Windows, macOS, Linux",
  description: "CLI that turns any React Native or Expo app into one offline HTML file you can share.",
  url: "https://rudrasamadhiya.github.io/onepeek/",
  downloadUrl: "https://www.npmjs.com/package/onepeek",
  softwareHelp: "https://rudrasamadhiya.github.io/onepeek/docs/",
  codeRepository: "https://github.com/Rudrasamadhiya/onepeek",
  license: "https://opensource.org/licenses/MIT",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  author: { "@type": "Person", name: "Rudrasamadhiya", url: "https://github.com/Rudrasamadhiya" },
};


export const viewport: Viewport = { themeColor: "#0d0c0b", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${geist.variable} ${mono.variable}`}>
      <body suppressHydrationWarning>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(LD) }} />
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
