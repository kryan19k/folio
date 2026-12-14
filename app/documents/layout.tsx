import { cookies } from "next/headers";
import { requirePageActor } from "@/lib/server/auth";
import { listDocuments } from "@/lib/server/documents";
import { Workspace } from "@/components/workspace/workspace";

export default async function DocumentsLayout({ children }: { children: React.ReactNode }) {
  const { person } = await requirePageActor();
  const documents = await listDocuments();
  const theme = (await cookies()).get("theme")?.value;
  return <Workspace person={person} initialDocuments={documents} initialTheme={theme === "light" || theme === "dark" ? theme : "system"}>{children}</Workspace>;
}
