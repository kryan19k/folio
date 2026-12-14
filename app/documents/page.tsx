import type { Metadata } from "next";
import { requirePageActor } from "@/lib/server/auth";
import { Home } from "@/components/workspace/home";

export const metadata: Metadata = { title: "Home" };
export default async function DocumentsPage() {
  await requirePageActor();
  return <Home />;
}
