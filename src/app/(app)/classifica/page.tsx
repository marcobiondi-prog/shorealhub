import type { Metadata } from "next";
import { Topbar } from "@/components/ui";
import { Leaderboard } from "./leaderboard";

export const metadata: Metadata = { title: "Classifica" };

export default function Page() {
  return (
    <>
      <Topbar crumb="Classifica" />
      <Leaderboard />
    </>
  );
}
