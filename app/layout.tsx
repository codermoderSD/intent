import type { Metadata } from "next";
import { JetBrains_Mono } from "next/font/google";
import "./globals.css";

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Intent - AI Expense Interpreter",
  description:
    "Browser-based AI that converts natural language into expense tracking actions",
  viewport: "width=device-width, initial-scale=1, maximum-scale=5",
  authors: [{ name: "Shubham Dalvi", url: "https://shubhamdalvi.in" }],
  creator: "Shubham Dalvi",
  publisher: "Shubham Dalvi",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://intent.shubhamdalvi.in",
    title: "Intent - AI Expense Interpreter",
    description:
      "Browser-based AI that converts natural language into expense tracking actions",
    siteName: "Intent",
    images: [
      {
        url: "/intent.png",
        width: 2880,
        height: 1630,
        alt: "Intent - AI Expense Interpreter",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Intent - AI Expense Interpreter",
    description:
      "Browser-based AI that converts natural language into expense tracking actions",
    images: ["/intent.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  icons: { icon: "/favicon.ico" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${mono.variable} antialiased`}>{children}</body>
    </html>
  );
}
