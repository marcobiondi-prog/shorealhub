import type { Metadata } from "next";
import { Topbar } from "@/components/ui";
import { Admin } from "./admin";

export const metadata: Metadata = { title: "Amministrazione", robots: { index: false } };

export default function Page() {
  return (
    <>
      <Topbar crumb="Amministrazione" />
      <Admin />
    </>
  );
}
