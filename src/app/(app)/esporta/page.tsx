import type { Metadata } from "next";
import { Topbar } from "@/components/ui";
import { Esporta } from "./esporta";

export const metadata: Metadata = { title: "Esporta" };

export default function Page() {
  return (
    <>
      <Topbar crumb="Esporta" />
      <Esporta />
    </>
  );
}
