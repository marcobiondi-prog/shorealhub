import type { Metadata } from "next";
import { Topbar } from "@/components/ui";
import { Cronologia } from "./cronologia";

export const metadata: Metadata = { title: "Cronologia" };

export default function Page() {
  return (
    <>
      <Topbar crumb="Cronologia" />
      <Cronologia />
    </>
  );
}
