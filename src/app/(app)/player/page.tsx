import type { Metadata } from "next";
import { Topbar } from "@/components/ui";
import { Player } from "./player";

export const metadata: Metadata = { title: "Player" };

export default function Page() {
  return (
    <>
      <Topbar crumb="Player" />
      <Player />
    </>
  );
}
