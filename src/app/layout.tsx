import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const title = "SimpleArch — Arch Linux Post-Install Script Generator";
const description =
  "Choose GPU drivers, desktop, packages and services for a fresh Arch Linux install, then generate one post-install setup script. Includes an archinstall guide.";

export const metadata: Metadata = {
  metadataBase: new URL("https://simplearch.live"),
  title,
  description,
  keywords: [
    "Arch Linux",
    "archinstall",
    "post-install script",
    "Arch Linux setup",
    "desktop selector",
  ],
  alternates: {
    canonical: "https://simplearch.live/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    url: "https://simplearch.live/",
    siteName: "SimpleArch",
    title,
    description,
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "SimpleArch post-install selector for Arch Linux",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/og.png"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-neutral-950 text-neutral-100 font-sans">
        {children}
      </body>
    </html>
  );
}
