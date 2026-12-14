import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Users } from "lucide-react";
import { signOut } from "@/app/actions";
import { requirePageActor } from "@/lib/server/auth";
import { listDocuments } from "@/lib/server/documents";
import { DocumentActions } from "@/components/workspace/document-actions";
import { LocalDate } from "@/components/workspace/local-date";

export const metadata: Metadata = { title: "Documents" };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { person } = await requirePageActor();
  const shared = (await searchParams).view === "shared";
  const all = await listDocuments();
  const mine = all.filter((d) => d.access === "owner");
  const received = all.filter((d) => d.access === "viewer");
  const documents = shared ? received : mine;
  const nav = [
    { href: "/documents", label: "My documents", icon: FileText, count: mine.length, active: !shared },
    { href: "/documents?view=shared", label: "Shared with me", icon: Users, count: received.length, active: shared },
  ];
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[232px_1fr]">
      <aside className="flex flex-col gap-4 border-line p-4 max-md:border-b md:sticky md:top-0 md:h-dvh md:border-r">
        <div className="flex items-center justify-between md:px-2 md:pt-1">
          <span className="text-lg font-semibold tracking-tight">Folio</span>
          <form action={signOut} className="md:hidden"><button className="text-sm text-muted underline">Sign out {person.name}</button></form>
        </div>
        <nav aria-label="Documents" className="flex gap-1 md:flex-col">
          {nav.map(({ href, label, icon: Icon, count, active }) => (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium ${active ? "bg-accent-soft text-accent" : "text-muted hover:bg-white"}`}>
              <Icon size={16} aria-hidden /><span>{label}</span><span className="ml-auto pl-1 tabular-nums">{count}</span>
            </Link>
          ))}
        </nav>
        <div className="mt-auto hidden px-2 text-sm md:block">
          <p className="font-medium">{person.name}</p>
          <p className="truncate text-muted">{person.email}</p>
          <form action={signOut}><button className="mt-2 text-muted underline hover:text-ink">Sign out</button></form>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-5xl p-4 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{shared ? "Shared with me" : "My documents"}</h1>
          <DocumentActions />
        </div>
        {documents.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-line bg-white px-6 py-14 text-center">
            <p className="font-medium">{shared ? "Nothing shared with you yet" : "No documents yet"}</p>
            <p className="mt-1 text-sm text-muted">{shared ? "When an owner gives you access, the document appears here." : "Start a new document, or import a .txt or .md file."}</p>
          </div>
        ) : (
          <div className="mt-6 overflow-hidden rounded-xl border border-line bg-white">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr><th className="px-4 py-2.5 font-medium">Title</th><th className="w-28 px-4 py-2.5 font-medium max-sm:hidden">Owner</th>
                  <th className="w-28 px-4 py-2.5 font-medium max-sm:hidden">Access</th><th className="w-40 px-4 py-2.5 font-medium">Updated</th></tr>
              </thead>
              <tbody>
                {documents.map((d) => (
                  <tr key={d.id} className="relative border-b border-line last:border-0 hover:bg-canvas">
                    <td className="truncate px-4 py-3">
                      <Link href={`/documents/${d.id}`} title={d.title} className="font-medium after:absolute after:inset-0">{d.title}</Link>
                    </td>
                    <td className="truncate px-4 py-3 text-muted max-sm:hidden">{d.access === "owner" ? "You" : d.ownerName}</td>
                    <td className="px-4 py-3 text-muted max-sm:hidden">{d.access === "owner" ? "Owner" : "Can view"}</td>
                    <td className="px-4 py-3 text-muted"><LocalDate value={d.updatedAt} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
