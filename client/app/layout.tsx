import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });

export const metadata: Metadata = {
  title: "Marcel | From commit to production",
  description: "Marcel is a deployment platform for turning your GitHub repositories into live websites.",
};

export const viewport: Viewport = { themeColor: "#090909" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${geist.variable}`}>
      <body>{children}</body>
    </html>
  );
}
