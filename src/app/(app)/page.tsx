import type { Metadata } from "next";
import { Topbar } from "@/components/ui";
import { Overview } from "./overview";

export const metadata: Metadata = { title: "Panoramica" };

export default function Panoramica() {
  return (
    <>
      <Topbar crumb="Panoramica" />
      <Overview />
    </>
  );
}
