"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { Copy, Ellipsis, ExternalLink, FileText, LayoutGrid, List, Menu, RotateCcw, Search, Star, Trash2, Users } from "lucide-react";
import { timeAgo } from "@/components/ui";
import type { DocumentSummary } from "@/lib/types";
import { useWorkspace, type View } from "./workspace";

const TITLES: Record<View, string> = { home: "My Documents", all: "My Documents", owned: "My Documents", shared: "Shared with Me", recent: "Recent", favorites: "Favorites", trash: "Trash" };
const TABS: { view: View; label: string }[] = [{ view: "all", label: "All" }, { view: "owned", label: "Owned" }, { view: "shared", label: "Shared" }, { view: "favorites", label: "Favorites" }];
const EMPTY: Partial<Record<View, string>> = { shared: "Documents people share with you appear here.", favorites: "Star a document to keep it close.", trash: "The trash is empty." };

export function DocumentRowMenu({ document: d }: { document: DocumentSummary }) {
  const { duplicate, setFavorite, setTrashed, destroy } = useWorkspace();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label={`Options for ${d.title}`} className="icon-btn relative z-10 size-8 hover:bg-raised"><Ellipsis size={18} /></DropdownMenu.Trigger>
      <DropdownMenu.Portal><DropdownMenu.Content className="menu" align="end" sideOffset={4}>
        {d.trashed ? <>
          <DropdownMenu.Item className="menu-item" onSelect={() => void setTrashed(d.id, false)}><RotateCcw size={16} />Restore</DropdownMenu.Item>
          <DropdownMenu.Item className="menu-item text-bad" onSelect={() => void destroy(d)}><Trash2 size={16} />Delete forever</DropdownMenu.Item>
        </> : <>
          <DropdownMenu.Item className="menu-item" onSelect={() => window.open(`/documents/${d.id}`, "_blank", "noopener")}><ExternalLink size={16} />Open in new tab</DropdownMenu.Item>
          <DropdownMenu.Item className="menu-item" onSelect={() => void setFavorite(d, !d.favorite)}><Star size={16} fill={d.favorite ? "currentColor" : "none"} />{d.favorite ? "Remove from favorites" : "Add to favorites"}</DropdownMenu.Item>
          <DropdownMenu.Item className="menu-item" onSelect={() => void duplicate(d.id)}><Copy size={16} />Make a copy</DropdownMenu.Item>
          {d.access === "owner" && <DropdownMenu.Item className="menu-item text-bad" onSelect={() => void setTrashed(d.id, true)}><Trash2 size={16} />Move to trash</DropdownMenu.Item>}
        </>}
      </DropdownMenu.Content></DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function DocumentList({ className }: { className: string }) {
  const { documents, view, setView, go, setMenuOpen } = useWorkspace();
  const pathname = usePathname();
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [grid, setGrid] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Inside a document Ctrl+K adds a link, as people expect.
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !(e.target as HTMLElement).closest?.(".folio-editor")) { e.preventDefault(); search.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const live = documents.filter((d) => d.trashed === (view === "trash") && d.title.toLowerCase().includes(query.trim().toLowerCase()));
  const owned = live.filter((d) => d.access === "owner"), shared = live.filter((d) => d.access !== "owner");
  const groups: { label?: string; items: DocumentSummary[] }[] =
    view === "owned" ? [{ label: "Owned by me", items: owned }]
    : view === "shared" ? [{ items: shared }]
    : view === "favorites" ? [{ items: live.filter((d) => d.favorite) }]
    : view === "recent" ? [{ items: live.slice(0, 20) }]
    : view === "trash" ? [{ items: live }]
    : [{ label: "Owned by me", items: owned }, { label: "Shared with me", items: shared }];
  const shown = groups.filter((g) => g.items.length);

  const card = (d: DocumentSummary) => {
    const active = pathname === `/documents/${d.id}`;
    const Icon = d.access === "owner" ? FileText : Users;
    return (
      <li key={d.id} className={`relative flex ${grid ? "flex-col rounded-xl border border-line p-3" : "items-center gap-3 rounded-lg border-b border-line px-2 py-3"} ${active ? "border-transparent bg-accent-soft" : "hover:bg-hover"}`}>
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${active || d.access !== "owner" ? "bg-raised text-accent" : "bg-hover"}`}><Icon size={18} aria-hidden /></span>
        <div className={`min-w-0 flex-1 ${grid ? "mt-2" : ""}`}>
          <a href={`/documents/${d.id}`} title={d.title} aria-current={active ? "page" : undefined} className="block truncate text-[15px] font-semibold after:absolute after:inset-0"
            onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); if (!active) void go(`/documents/${d.id}`); }}>{d.title}</a>
          <p className="truncate text-sm text-muted" suppressHydrationWarning>{d.access === "owner" ? "Edited " : `Shared by ${d.ownerName} · `}{timeAgo(d.updatedAt)}</p>
        </div>
        <div className={grid ? "absolute top-2 right-2" : "flex items-center"}>
          {d.favorite && !grid && <Star size={14} className="text-accent" fill="currentColor" aria-label="Favorite" />}
          <DocumentRowMenu document={d} />
        </div>
      </li>
    );
  };

  return (
    <section aria-label={TITLES[view]} className={`no-print w-full shrink-0 flex-col overflow-y-auto border-r border-line bg-panel px-4 py-5 lg:w-80 ${className}`}>
      <div className="flex items-center gap-2">
        <button className="icon-btn xl:hidden" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
        <h1 className="flex-1 text-[22px] font-bold tracking-tight">{TITLES[view]}</h1>
        <button className="icon-btn bg-hover" aria-label={grid ? "Show as list" : "Show as grid"} onClick={() => setGrid(!grid)}>{grid ? <List size={18} /> : <LayoutGrid size={18} />}</button>
      </div>
      <div className="relative mt-4">
        <Search size={18} className="pointer-events-none absolute top-2.5 left-3 text-muted" aria-hidden />
        <input ref={search} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search documents…" aria-label="Search documents" className="field pr-16 pl-10" />
        {!query && <kbd className="pointer-events-none absolute top-2 right-2 rounded-md bg-hover px-2 py-1 font-sans text-xs text-muted">Ctrl K</kbd>}
      </div>
      {["home", "all", "owned", "shared", "favorites"].includes(view) && (
        <div className="mt-3 flex gap-1" role="group" aria-label="Filter">
          {TABS.map((t) => { const on = t.view === view || (t.view === "all" && view === "home"); return (
            <button key={t.view} aria-pressed={on} onClick={() => setView(t.view)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${on ? "bg-accent-soft text-accent" : "text-muted hover:bg-hover"}`}>{t.label}</button>
          ); })}
        </div>
      )}
      {shown.map((g) => (
        <div key={g.label ?? "items"} className="mt-5">
          {g.label && <h2 className="mb-2 flex items-center gap-2.5 text-[15px] font-bold">{g.label}<span className="rounded-full bg-hover px-2 py-0.5 text-xs font-medium">{g.items.length}</span></h2>}
          <ul className={grid ? "grid grid-cols-2 gap-2" : ""}>{g.items.map(card)}</ul>
        </div>
      ))}
      {!shown.length && <p className="mt-10 text-center text-sm text-muted">{query ? `Nothing matches “${query}”.` : EMPTY[view] ?? "Create or import a document to get started."}</p>}
    </section>
  );
}
