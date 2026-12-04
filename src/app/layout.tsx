import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { PwaStart } from "@/components/pwa";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Reelhub", template: "%s · Reelhub" },
  description: "Showreel generati dall'AI a partire dal tuo archivio video.",
  applicationName: "Reelhub",
  appleWebApp: { capable: true, title: "Reelhub", statusBarStyle: "black" },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/icons/icon-32.png", sizes: "32x32" },
      { url: "/icons/icon-192.png", sizes: "192x192" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#1a2a52",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        {children}
        <PwaStart />
        {/* Telefono in orizzontale: l'app si usa solo in verticale. */}
        <div className="rotate-overlay bg-nav fixed inset-0 z-[2000] hidden flex-col items-center justify-center gap-3 px-6 text-center text-nav-text">
          <svg
            width="44"
            height="44"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <rect x="7" y="2" width="10" height="20" rx="2" />
            <path d="M11 18h2" />
          </svg>
          <p className="text-lg font-semibold text-white">Ruota il telefono in verticale</p>
          <p className="text-sm">Reelhub si usa con il telefono in verticale.</p>
        </div>
      </body>
    </html>
  );
}
