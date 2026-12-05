import { OfflineBanner } from "@/components/pwa";
import { Suspense } from "react";
import { MobileNav, Sidebar } from "@/components/sidebar";
import { MeProvider } from "@/lib/me";
import { ReelProvider } from "@/lib/reel-store";
import { HapticsListener } from "@/components/haptics-listener";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <MeProvider>
      <ReelProvider>
        <div className="flex min-h-screen">
          <Suspense fallback={<div className="bg-nav h-screen w-[232px] shrink-0 max-md:hidden" />}>
            <Sidebar />
          </Suspense>
          <div className="flex min-w-0 flex-1 flex-col">
            <Suspense fallback={<div className="bg-nav h-14 md:hidden" />}>
              <MobileNav />
            </Suspense>
            <OfflineBanner />
            <HapticsListener />
            {children}
          </div>
        </div>
      </ReelProvider>
    </MeProvider>
  );
}
