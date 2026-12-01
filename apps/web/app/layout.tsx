import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { CategoryGate } from "@/components/CategoryGate";
import { Nav } from "@/components/Nav";
import { THEME_SCRIPT } from "@/lib/categories";
import { StoreProvider } from "@/lib/store";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk" });

export const metadata: Metadata = {
  title: "swapr — trade the bottles you're bored of",
  description: "Discovery and trading demo for fragrance bottles and wine.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-category is set before paint by THEME_SCRIPT, so React must not fight it.
    <html lang="en" className={`${inter.variable} ${grotesk.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <CategoryGate>
          <StoreProvider>
            <div className="shell">
              <Nav />
              {children}
            </div>
          </StoreProvider>
        </CategoryGate>
      </body>
    </html>
  );
}
