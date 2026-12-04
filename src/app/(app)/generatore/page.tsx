import type { Metadata } from "next";
import { Topbar } from "@/components/ui";
import { Generatore } from "./generatore";

export const metadata: Metadata = { title: "Generatore" };

export default function Page() {
  return (
    <>
      <Topbar crumb="Generatore" />
      <Generatore />
    </>
  );
}
