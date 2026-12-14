"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import { ArrowLeft, Share2 } from "lucide-react";
import { RequestError, messageOf, sendJson } from "@/lib/api";
import { Autosave, type SaveState } from "@/lib/autosave";
import { extensions } from "@/lib/editor-schema";
import type { FolioDocument } from "@/lib/types";
import { ShareDialog } from "./share-dialog";
import { Toolbar } from "./toolbar";

type Snapshot = { title: string; content: JSONContent };
const UNTITLED = "Untitled document";
const STATUS: Record<SaveState, { label: string; className: string }> = {
  saved: { label: "Saved", className: "text-good" },
  unsaved: { label: "Unsaved changes", className: "text-muted" },
  saving: { label: "Saving…", className: "text-muted" },
  error: { label: "Not saved", className: "text-bad" },
  conflict: { label: "Conflict", className: "text-bad" },
};

export function DocumentEditor({ document: doc, accountName }: { document: FolioDocument; accountName: string }) {
  const router = useRouter();
  const owner = doc.access === "owner";
  const [title, setTitle] = useState(doc.title);
  const [status, setStatus] = useState<{ state: SaveState; message?: string }>({ state: "saved" });
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const leaving = useRef(false);

  const [autosave] = useState(() => new Autosave<Snapshot>({
    revision: doc.revision,
    onState: (state, message) => setStatus({ state, message }),
    save: async (snapshot, expectedRevision) => {
      try {
        const saved = await sendJson<FolioDocument>(`/api/documents/${doc.id}`, "PATCH", { ...snapshot, expectedRevision });
        return { ok: true, revision: saved.revision };
      } catch (e) {
        return { ok: false, conflict: e instanceof RequestError && e.status === 409, message: messageOf(e) };
      }
    },
  }));

  const latest = useRef<Snapshot>({ title: doc.title, content: doc.content });
  const change = (part: Partial<Snapshot>) => {
    latest.current = { ...latest.current, ...part };
    autosave.change(latest.current);
  };

  const editor = useEditor({
    extensions,
    content: doc.content,
    editable: owner,
    immediatelyRender: false,
    editorProps: { attributes: { class: "folio-editor", "aria-label": "Document content", ...(owner && { role: "textbox", "aria-multiline": "true" }) } },
    onUpdate: ({ editor }) => change({ content: editor.getJSON() }),
  });

  useEffect(() => {
    if (!owner) return;
    const beforeUnload = (e: BeforeUnloadEvent) => { if (autosave.dirty && !leaving.current) e.preventDefault(); };
    const keydown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); void autosave.flush(); }
    };
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("keydown", keydown);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("keydown", keydown);
      if (!leaving.current) void autosave.flush(); // browser Back leaves without our back button
    };
  }, [autosave, owner]);

  async function back() {
    if (owner && !(await autosave.flush())) {
      if (!confirm("Your latest changes are not saved. Leave and discard them?")) return;
      leaving.current = true;
    }
    router.push(owner ? "/documents" : "/documents?view=shared");
  }
  async function copyText() {
    try { await navigator.clipboard.writeText(`${title}\n\n${editor?.getText() ?? ""}`); setCopied(true); }
    catch { alert("Copying was blocked. Select the text and copy it manually."); }
  }
  function reloadLatest() {
    if (!confirm("Discard your unsaved changes and load the latest version?")) return;
    leaving.current = true;
    location.reload();
  }

  const { label, className } = STATUS[status.state];
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-line bg-white">
        <div className="flex h-14 items-center gap-2 px-2 sm:gap-3 sm:px-4">
          <button className="rounded-lg p-2 hover:bg-canvas" onClick={back} aria-label="Back to documents"><ArrowLeft size={18} /></button>
          {owner ? (
            <input aria-label="Document title" value={title} maxLength={120}
              className="min-w-0 flex-1 truncate rounded-md px-2 py-1 font-semibold hover:bg-canvas"
              onChange={(e) => { setTitle(e.target.value); change({ title: e.target.value.trim() || UNTITLED }); }}
              onBlur={() => { if (!title.trim()) setTitle(UNTITLED); }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); editor?.commands.focus("start"); } }} />
          ) : <h1 className="min-w-0 flex-1 truncate px-2 font-semibold" title={title}>{title}</h1>}
          {owner && <span role="status" aria-live="polite" className={`text-sm whitespace-nowrap ${className}`}>{label}</span>}
          <span className="text-sm whitespace-nowrap text-muted max-sm:hidden">{accountName}</span>
          {owner && <button className="btn-primary" onClick={() => setSharing(true)}><Share2 size={16} aria-hidden />Share</button>}
        </div>
        {owner && editor && <Toolbar editor={editor} />}
        {!owner && <p className="border-t border-line bg-accent-soft px-4 py-2 text-sm">Shared by {doc.ownerName}. You can view this document but not change it.</p>}
        {(status.state === "error" || status.state === "conflict") && (
          <div role="alert" className="flex flex-wrap items-center gap-2 border-t border-line bg-red-50 px-4 py-2 text-sm">
            <span className="mr-auto text-bad">
              {status.message} {status.state === "conflict" && "Autosave is paused so nothing gets overwritten. Copy your text before loading the latest version."}
            </span>
            <button className="btn" onClick={copyText}>{copied ? "Copied" : "Copy my text"}</button>
            {status.state === "error"
              ? <button className="btn" onClick={() => void autosave.flush()}>Retry</button>
              : <button className="btn" onClick={reloadLatest}>Load latest</button>}
          </div>
        )}
      </header>
      <main className="mx-auto max-w-[820px] sm:px-4 sm:py-8">
        <div className="bg-white px-5 py-8 sm:rounded-xl sm:border sm:border-line sm:p-12 sm:shadow-sm md:px-20 md:py-16">
          <EditorContent editor={editor} />
        </div>
      </main>
      {sharing && <ShareDialog documentId={doc.id} ownerName={doc.ownerName} onClose={() => setSharing(false)} />}
    </div>
  );
}
