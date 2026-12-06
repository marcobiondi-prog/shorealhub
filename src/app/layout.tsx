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
  themeColor: "#1b1c20",
  colorScheme: "dark",
  viewportFit: "cover",
  // È un'app: niente zoom con due dita né ingrandimento quando si tocca un campo di testo.
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        {children}
        <PwaStart />
      </body>
    </html>
  );
}
