import type { Metadata } from "next";
import { Topbar } from "@/components/ui";
import { Editor } from "./editor";

export const metadata: Metadata = { title: "Editor" };

export default function Page() {
  return (
    <>
      <Topbar crumb="Editor" />
      <Editor />
    </>
  );
}
