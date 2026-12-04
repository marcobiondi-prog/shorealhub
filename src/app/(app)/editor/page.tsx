import type { Metadata } from "next";
import { Topbar } from "@/components/ui";
import { Editor } from "./editor";
import { EditorGate } from "./editor-gate";

export const metadata: Metadata = { title: "Editor" };

export default function Page() {
  return (
    <>
      <Topbar crumb="Editor" />
      <EditorGate>
        <Editor />
      </EditorGate>
    </>
  );
}
