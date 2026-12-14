"use client";
import { FileText, Menu, Plus, Users } from "lucide-react";
import { timeAgo } from "@/components/ui";
import { templates } from "@/lib/templates";
import { useWorkspace } from "./workspace";

export function Home() {
  const { person, documents, create, go, busy, setMenuOpen, setView } = useWorkspace();
  const recent = documents.filter((d) => !d.trashed).slice(0, 6);
  return (
    <main className="h-full overflow-y-auto px-5 py-6 md:px-10 md:py-10">
      <div className="mx-auto max-w-4xl">
        <div className="flex items-center gap-2">
          <button className="icon-btn xl:hidden" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
          <h1 className="text-3xl font-bold tracking-tight">Welcome, {person.name}</h1>
        </div>
        <h2 className="mt-8 text-lg font-bold">Start a document</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {templates.map((t, i) => (
            <button key={t.name} disabled={!!busy} onClick={() => create({ title: t.title, content: t.content })} className="flex flex-col items-start rounded-xl border border-line bg-raised p-4 text-left hover:border-accent hover:bg-accent-soft disabled:opacity-60">
              <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent">{i ? <FileText size={20} aria-hidden /> : <Plus size={20} aria-hidden />}</span>
              <span className="mt-3 block font-semibold">{t.name}</span><span className="block text-sm text-muted">{t.description}</span>
            </button>
          ))}
        </div>
        <div className="mt-9 flex items-center justify-between"><h2 className="text-lg font-bold">Recent</h2><button className="text-sm font-medium text-accent hover:underline lg:hidden" onClick={() => setView("all")}>All documents</button></div>
        {recent.length ? (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {recent.map((d) => { const Icon = d.access === "owner" ? FileText : Users; return (
              <li key={d.id}><button onClick={() => void go(`/documents/${d.id}`)} className="flex w-full items-center gap-3 rounded-xl border border-line bg-raised p-4 text-left hover:border-accent">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-hover text-accent"><Icon size={19} aria-hidden /></span>
                <span className="min-w-0"><span className="block truncate font-semibold">{d.title}</span><span className="block truncate text-sm text-muted" suppressHydrationWarning>{timeAgo(d.updatedAt)}{d.updatedByName && ` by ${d.updatedByName === person.name ? "you" : d.updatedByName}`}</span></span>
              </button></li>
            ); })}
          </ul>
        ) : <p className="mt-3 text-sm text-muted">Documents you open or create will show up here.</p>}
      </div>
    </main>
  );
}
