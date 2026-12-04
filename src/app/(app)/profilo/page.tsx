import type { Metadata } from "next";
import { Topbar } from "@/components/ui";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Profilo" };

export default function Page() {
  return (
    <>
      <Topbar crumb="Profilo" />
      <ProfileForm />
    </>
  );
}
