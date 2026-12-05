import { OfflineBanner } from "@/components/pwa";
import { Suspense } from "react";
import { MobileNav, Sidebar } from "@/components/sidebar";
import { MeProvider } from "@/lib/me";
import { ReelProvider } from "@/lib/reel-store";
import { VoiceDock, VoiceSessionProvider } from "@/lib/voice-session";
import { ExportDock, ExportSessionProvider } from "@/lib/export-session";
import { HapticsListener } from "@/components/haptics-listener";
import { FileDrop } from "@/components/file-drop";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <MeProvider>
      <ReelProvider>
        <VoiceSessionProvider>
          <ExportSessionProvider>
            <div className="flex min-h-screen">
              <Suspense fallback={<div className="bg-nav h-screen w-[14.5rem] shrink-0 max-md:hidden" />}>
                <Sidebar />
              </Suspense>
              <div className="flex min-w-0 flex-1 flex-col">
                <Suspense fallback={<div className="bg-nav h-14 md:hidden" />}>
                  <MobileNav />
                </Suspense>
                <OfflineBanner />
                <VoiceDock />
                <ExportDock />
                <HapticsListener />
                <FileDrop />
                {children}
              </div>
            </div>
          </ExportSessionProvider>
        </VoiceSessionProvider>
      </ReelProvider>
    </MeProvider>
  );
}
