import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { WalletProvider } from "@/context/WalletContext";
import { HeroUIProvider } from "@heroui/react";
import { ErrorBoundary } from "@/components/ErrorBoundary";

const sfMono = localFont({
  src: [{ path: "./fonts/sf-mono-bold.otf", weight: "700", style: "normal" }],
  display: "swap",
  variable: "--font-sf-mono",
});

const sfCompact = localFont({
  src: [{ path: "./fonts/sf-compact-text-regular.otf", weight: "400", style: "normal" }],
  display: "swap",
  variable: "--font-sf-compact",
});

const sfProRounded = localFont({
  src: [{ path: "./fonts/sf-pro-rounded-regular.otf", weight: "400", style: "normal" }],
  display: "swap",
  variable: "--font-sf-rounded",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.abdwallet.com"),
  title: {
    default: "ABD Wallet — Anonymous Burner & Disposable Multi-Chain Wallet",
    template: "%s | ABD Wallet",
  },
  description:
    "ABD (Anonymous · Burner · Disposable) non-custodial wallet for 13+ chains (EVM, Bitcoin, Solana, TRON, Sui). No signup, no KYC, AES-256 client-side keys, GoPlus risk scan & tx simulator.",
  keywords: [
    "burner wallet",
    "disposable crypto wallet",
    "anonymous evm wallet",
    "temp crypto wallet",
    "anti drainer wallet",
    "token approval checker",
    "rug pull token scanner",
    "bip39 seed generator",
  ],
  openGraph: {
    type: "website",
    url: "https://www.abdwallet.com",
    siteName: "ABD Wallet",
    title: "ABD Wallet — Anonymous Burner & Disposable Multi-Chain Wallet",
    description:
      "Spawn an isolated non-custodial burner wallet in seconds across EVM, Bitcoin, Solana, TRON, and Sui. Built-in tx simulation & GoPlus risk scanner.",
    images: [{ url: "/og-image.png?v=3", width: 1200, height: 630, alt: "ABD Wallet" }],
  },
  twitter: {
    card: "summary_large_image",
    site: "@abdwallet",
    creator: "@abdwallet",
    title: "ABD Wallet — Anonymous Burner & Disposable Multi-Chain Wallet",
    description:
      "Zero-signup disposable crypto wallet with pre-sign simulation, GoPlus scanner, and client-side AES-256 keys.",
    images: ["/og-image.png?v=3"],
  },
  icons: {
    icon: [
      { url: "/icon.png", sizes: "512x512", type: "image/png" },
      { url: "/favicon.ico", sizes: "32x32" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block"
        />
      </head>
      <body className={`${sfMono.variable} ${sfCompact.variable} ${sfProRounded.variable} font-sans bg-abd-black text-abd-white min-h-screen`}>
        <HeroUIProvider>
          <WalletProvider>
            <ErrorBoundary>
              {children}
            </ErrorBoundary>
          </WalletProvider>
        </HeroUIProvider>
      </body>
    </html>
  );
}
