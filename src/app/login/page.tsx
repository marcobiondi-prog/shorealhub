import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Accedi" };

export default function LoginPage() {
  return (
    <div className="flex min-h-screen">
      <aside className="bg-nav flex w-[26.25rem] shrink-0 flex-col justify-between p-10 max-lg:hidden">
        <div className="flex items-center gap-3 text-white">
          <span className="flex size-[2.125rem] items-center justify-center rounded-[0.5625rem] bg-[#f4f6fa] text-navy-900">
            <LogoMark size={1.875} />
          </span>
          <span className="text-lg font-bold">Reelhub</span>
        </div>
        <div className="flex flex-col gap-3">
          <h2 className="text-3xl font-bold tracking-tight text-white">Dal tuo archivio al reel, in una sessione.</h2>
          <p className="text-[0.9375rem] leading-relaxed text-[#c9d5ec]">
            Carica le clip, lascia che l&apos;AI scelga i momenti migliori e rifinisci il montaggio prima di esportarlo.
          </p>
        </div>
      </aside>
      <main className="flex flex-1 flex-col items-center justify-center gap-10 px-6 py-12">
        <Suspense>
          <LoginForm googleClientId={process.env.GOOGLE_CLIENT_ID} />
        </Suspense>
        <nav className="flex gap-4 text-xs text-faint">
          <Link href="/privacy" className="hover:text-ink hover:underline">
            Privacy
          </Link>
          <Link href="/termini" className="hover:text-ink hover:underline">
            Termini di servizio
          </Link>
        </nav>
      </main>
    </div>
  );
}
