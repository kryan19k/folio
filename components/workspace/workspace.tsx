"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, messageOf, sendJson } from "@/lib/api";
import type { DocumentSummary, Person } from "@/lib/types";
import type { JSONContent } from "@tiptap/core";
import { DocumentList } from "./document-list";
import { Sidebar } from "./sidebar";

export type View = "home" | "all" | "owned" | "shared" | "recent" | "favorites" | "trash";
export type Theme = "light" | "dark" | "system";

type WorkspaceContext = {
  person: Person; documents: DocumentSummary[]; refresh: () => Promise<void>;
  update: (id: string, change: Partial<DocumentSummary>) => void;
  view: View; setView: (view: View) => void; go: (href: string) => Promise<boolean>;
  /** The open editor registers here so nothing navigates away from unsaved work. */
  guardRef: React.RefObject<(() => Promise<boolean>) | null>;
  busy: string; create: (input: { title?: string; content?: JSONContent }) => Promise<void>; importFile: (file: File) => Promise<void>;
  duplicate: (id: string) => Promise<void>; setFavorite: (d: DocumentSummary, favorite: boolean) => Promise<void>;
  setTrashed: (id: string, trashed: boolean) => Promise<boolean>; destroy: (d: DocumentSummary) => Promise<void>;
  notify: (message: string, bad?: boolean) => void;
  listOpen: boolean; setListOpen: (open: boolean) => void; menuOpen: boolean; setMenuOpen: (open: boolean) => void;
  theme: Theme; setTheme: (theme: Theme) => void;
};
const Context = createContext<WorkspaceContext | null>(null);
export const useWorkspace = () => useContext(Context)!;

export function Workspace({ person, initialDocuments, initialTheme, children }: { person: Person; initialDocuments: DocumentSummary[]; initialTheme: Theme; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [documents, setDocuments] = useState(initialDocuments);
  const [view, setView] = useState<View>(pathname === "/documents" ? "home" : "all");
  const [busy, setBusy] = useState("");
  const [toast, setToast] = useState<{ text: string; bad?: boolean }>();
  const [listOpen, setListOpen] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setThemeState] = useState(initialTheme);
  const guardRef = useRef<(() => Promise<boolean>) | null>(null);

  const notify = useCallback((text: string, bad?: boolean) => setToast({ text, bad }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), toast.bad ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const refresh = useCallback(async () => {
    try { setDocuments((await api<{ documents: DocumentSummary[] }>("/api/documents")).documents); }
    catch { /* The list keeps its last known state; the next refresh tries again. */ }
  }, []);
  useEffect(() => {
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const update = useCallback((id: string, change: Partial<DocumentSummary>) =>
    setDocuments((all) => all.map((d) => d.id === id ? { ...d, ...change } : d).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))), []);

  const value = useMemo<WorkspaceContext>(() => {
    const go = async (href: string) => {
      setMenuOpen(false);
      if (guardRef.current && !(await guardRef.current())) return false;
      router.push(href);
      return true;
    };
    const run = async (label: string, work: () => Promise<void>) => {
      if (busy) return;
      setBusy(label);
      try { await work(); } catch (e) { notify(messageOf(e), true); } finally { setBusy(""); }
    };
    const setTheme = (next: Theme) => {
      setThemeState(next);
      if (next === "system") { delete document.documentElement.dataset.theme; document.cookie = "theme=; path=/; max-age=0"; }
      else { document.documentElement.dataset.theme = next; document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`; }
    };
    return {
      person, documents, refresh, update, view, setView, go, guardRef, busy, notify, listOpen, setListOpen, menuOpen, setMenuOpen, theme, setTheme,
      create: (input) => run("create", async () => {
        const created = await sendJson<DocumentSummary>("/api/documents", "POST", input);
        await refresh();
        await go(`/documents/${created.id}`);
      }),
      importFile: (file) => run("import", async () => {
        const { importDocument } = await import("@/lib/convert");
        const { id, skipped } = await importDocument(file);
        await refresh();
        if (skipped) notify(`Imported, but ${skipped} image${skipped > 1 ? "s" : ""} could not be included.`, true);
        await go(`/documents/${id}`);
      }),
      duplicate: (id) => run("duplicate", async () => {
        if (guardRef.current && pathname.endsWith(id) && !(await guardRef.current())) return;
        const copy = await api<DocumentSummary>(`/api/documents/${id}/duplicate`, { method: "POST" });
        await refresh();
        await go(`/documents/${copy.id}`);
      }),
      setFavorite: async (d, favorite) => {
        update(d.id, { favorite });
        try { await sendJson(`/api/documents/${d.id}/state`, "PATCH", { favorite }); }
        catch (e) { update(d.id, { favorite: !favorite }); notify(messageOf(e), true); }
      },
      setTrashed: async (id, trashed) => {
        if (trashed && pathname.endsWith(id) && !(await go("/documents"))) return false;
        try {
          await sendJson(`/api/documents/${id}/state`, "PATCH", { trashed });
          update(id, { trashed });
          notify(trashed ? "Moved to trash. People you shared it with can no longer open it." : "Restored.");
          return true;
        } catch (e) { notify(messageOf(e), true); return false; }
      },
      destroy: async (d) => {
        if (!confirm(`Delete “${d.title}” forever? This cannot be undone.`)) return;
        if (pathname.endsWith(d.id)) router.push("/documents");
        try { await api(`/api/documents/${d.id}`, { method: "DELETE" }); setDocuments((all) => all.filter((x) => x.id !== d.id)); notify("Deleted forever."); }
        catch (e) { notify(messageOf(e), true); }
      },
    };
  }, [person, documents, refresh, update, view, busy, notify, listOpen, menuOpen, theme, router, pathname]);

  const atHome = pathname === "/documents";
  return (
    <Context.Provider value={value}>
      <div className="print-flow flex h-dvh overflow-hidden">
        <Sidebar />
        <DocumentList className={`${atHome ? (view === "home" ? "hidden lg:flex" : "flex") : "hidden"} ${listOpen || atHome ? "lg:flex" : "lg:hidden"}`} />
        <div className={`print-flow min-w-0 flex-1 bg-paper ${atHome && view !== "home" ? "hidden lg:block" : ""}`}>{children}</div>
      </div>
      <div role="status" aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
        {toast && <p className={`rounded-xl border border-line bg-raised px-4 py-3 text-sm font-medium shadow-xl ${toast.bad ? "text-bad" : ""}`}>{toast.text}</p>}
      </div>
    </Context.Provider>
  );
}
