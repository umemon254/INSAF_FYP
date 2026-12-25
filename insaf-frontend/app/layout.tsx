import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import AiButton from "./AiButton";

// Inter for text, Poppins for headings. Next.js downloads them once and serves them with the app.
const inter = Inter({ subsets: ["latin"], variable: "--font-body" });
const poppins = Poppins({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-head" });

export const metadata: Metadata = {
  title: "INSAF",
  description: "Legal information and lawyer directory",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${inter.variable} ${poppins.variable}`}>
      <body>
        {children}
        <AiButton />
      </body>
    </html>
  );
}