import type { Metadata } from "next";
import { Topbar } from "@/components/ui";
import { Pricing } from "./pricing";

export const metadata: Metadata = { title: "Abbonamento" };

export default function Page() {
  return (
    <>
      <Topbar crumb="Abbonamento" />
      <main className="flex flex-col items-center gap-9 px-8 py-12 max-md:px-4">
        <Pricing />
      </main>
    </>
  );
}
