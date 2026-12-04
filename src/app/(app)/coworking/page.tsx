import type { Metadata } from "next";
import { Topbar } from "@/components/ui";
import { Coworking } from "./coworking";

export const metadata: Metadata = { title: "Coworking" };

export default function Page() {
  return (
    <>
      <Topbar crumb="Coworking" />
      <Coworking />
    </>
  );
}
