"use client";
import { useEffect, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from "@tiptap/react";
import { Check, MessageSquarePlus, RotateCcw, Trash2, X } from "lucide-react";
import { api, messageOf, sendJson } from "@/lib/api";
import { cleanContent, extensions } from "@/lib/editor-schema";
import { highlightKey } from "@/lib/editor-highlights";
import { BREAK, listSuggestions, settle, type Suggestion } from "@/lib/suggestions";
import type { Access, Comment, Version } from "@/lib/types";
import { Avatar, Dialog, timeAgo } from "@/components/ui";
import { useWorkspace } from "@/components/workspace/workspace";

export type Draft = { quote?: string; position?: number };

function Header({ title, onClose }: { title: string; onClose: () => void }) {
  return <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2><button className="icon-btn" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}><X size={18} /></button></div>;
}

function Composer({ label, onSubmit, onCancel, autoFocus }: { label: string; onSubmit: (body: string) => Promise<void>; onCancel?: () => void; autoFocus?: boolean }) {
  const { notify } = useWorkspace();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!body.trim() || busy) return;
    setBusy(true);
    try { await onSubmit(body); setBody(""); } catch (e) { notify(messageOf(e), true); } finally { setBusy(false); }
  };
  return (
    <form className="mt-2" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <textarea autoFocus={autoFocus} aria-label={label} placeholder={label} rows={body || autoFocus ? 3 : 1} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit(); } }} className="field h-auto resize-none py-2" />
      {(body || onCancel) && <div className="mt-2 flex gap-2"><button className="btn-primary h-9" disabled={busy || !body.trim()}>Post</button><button type="button" className="btn h-9" onClick={() => { setBody(""); onCancel?.(); }}>Cancel</button></div>}
    </form>
  );
}

/** Edits waiting for a decision. Anyone who can edit may accept or reject them. */
function Suggestions({ editor, canEdit }: { editor: Editor; canEdit: boolean }) {
  const list = useEditorState({ editor, selector: ({ editor: e }) => listSuggestions(e.state.doc) });
  const decide = (ids: string[] | null, accept: boolean) => editor.view.dispatch(settle(editor.state, ids, accept));
  const show = (s: Suggestion) => editor.view.domAtPos(s.from + 1).node.parentElement?.scrollIntoView({ block: "center", behavior: "smooth" });
  const quote = (text: string) => `“${text.replaceAll(BREAK, "¶").slice(0, 200)}”`;
  if (!list.length) return null;
  return (
    <section aria-label="Suggestions" className="mb-5">
      <div className="mb-2 flex items-center gap-1"><h3 className="mr-auto font-bold">Suggestions ({list.length})</h3>
        {canEdit && list.length > 1 && <><button className="btn h-8 px-2.5" onClick={() => decide(null, true)}>Accept all</button><button className="btn h-8 px-2.5" onClick={() => decide(null, false)}>Reject all</button></>}</div>
      <ul className="space-y-2">{list.map((s) => (
        <li key={s.id} onClick={() => show(s)} className="rounded-xl border border-line bg-raised p-3 text-sm">
          <div className="flex items-center gap-2.5"><Avatar name={s.name} size={28} /><p className="min-w-0 flex-1"><b>{s.name}</b> <span className="text-muted">{timeAgo(s.at)}</span></p>
            {canEdit && <><button className="icon-btn size-8 text-good" aria-label="Accept suggestion" title="Accept" onClick={(e) => { e.stopPropagation(); decide([s.id], true); }}><Check size={18} /></button>
              <button className="icon-btn size-8 text-bad" aria-label="Reject suggestion" title="Reject" onClick={(e) => { e.stopPropagation(); decide([s.id], false); }}><X size={18} /></button></>}</div>
          {s.removed && <p className="mt-1.5 break-words"><b>{s.added ? "Replace" : "Delete"}</b> {quote(s.removed)}</p>}
          {s.added && <p className="mt-1.5 break-words"><b>{s.removed ? "with" : "Add"}</b> {quote(s.added)}</p>}
        </li>
      ))}</ul>
    </section>
  );
}

export function CommentsPanel({ documentId, editor, comments, reload, draft, setDraft, active, setActive, access, canEdit, startComment, onClose }: {
  canEdit: boolean;
  documentId: string; editor: Editor; comments: Comment[]; reload: () => Promise<void>; draft: Draft | null; setDraft: (d: Draft | null) => void;
  active: string | null; setActive: (id: string | null) => void; access: Access; startComment: () => void; onClose: () => void;
}) {
  const { person, notify } = useWorkspace();
  const [resolved, setResolved] = useState(false);
  const path = `/api/documents/${documentId}/comments`;
  const threads = comments.filter((c) => !c.parentId && c.resolved === resolved);
  const act = async (work: () => Promise<unknown>) => { try { await work(); await reload(); } catch (e) { notify(messageOf(e), true); } };
  const post = async (body: string, extra: object) => { await sendJson(path, "POST", { body, ...extra }); setDraft(null); await reload(); };
  const focus = (c: Comment) => {
    setActive(c.id);
    const at = highlightKey.getState(editor.state)?.anchors.get(c.id);
    if (at) editor.view.domAtPos(at.from).node.parentElement?.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  const remove = (c: Comment) => { if (confirm(c.parentId ? "Delete this reply?" : "Delete this comment and its replies?")) void act(() => api(`${path}/${c.id}`, { method: "DELETE" })); };
  const entry = (c: Comment) => (
    <div className="flex gap-2.5">
      <Avatar name={c.authorName} size={28} />
      <div className="min-w-0 flex-1 text-sm"><p><b>{c.authorName}</b> <span className="text-muted">{timeAgo(c.createdAt)}</span></p><p className="break-words whitespace-pre-wrap">{c.body}</p></div>
      {(c.authorId === person.id || access === "owner") && <button className="icon-btn size-7 text-muted" aria-label="Delete comment" onClick={(e) => { e.stopPropagation(); remove(c); }}><Trash2 size={14} /></button>}
    </div>
  );
  return (
    <>
      <Header title="Comments" onClose={onClose} />
      <Suggestions editor={editor} canEdit={canEdit} />
      <div className="mb-3 flex gap-1">{[false, true].map((r) => <button key={String(r)} aria-pressed={resolved === r} onClick={() => setResolved(r)} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${resolved === r ? "bg-accent-soft text-accent" : "text-muted hover:bg-hover"}`}>{r ? "Resolved" : "Open"}</button>)}</div>
      {draft ? (
        <div className="mb-3 rounded-xl border border-accent bg-raised p-3">
          {draft.quote ? <p className="line-clamp-3 border-l-2 border-accent pl-2 text-sm text-muted">{draft.quote}</p> : <p className="text-sm text-muted">On the whole document. Select text first to comment on a passage.</p>}
          <Composer autoFocus label="Write a comment" onSubmit={(body) => post(body, draft)} onCancel={() => setDraft(null)} />
        </div>
      ) : <button className="btn mb-3 w-full" onMouseDown={(e) => e.preventDefault()} onClick={startComment}><MessageSquarePlus size={16} aria-hidden />Add a comment</button>}
      <ul className="space-y-3">
        {threads.map((c) => (
          <li key={c.id} onClick={() => focus(c)} className={`space-y-3 rounded-xl border bg-raised p-3 ${active === c.id ? "border-accent" : "border-line"}`}>
            {c.quote && <p className="line-clamp-2 border-l-2 border-accent pl-2 text-sm text-muted">{c.quote}</p>}
            {entry(c)}
            {comments.filter((r) => r.parentId === c.id).map((r) => <div key={r.id}>{entry(r)}</div>)}
            {!c.resolved && <Composer label="Reply" onSubmit={(body) => post(body, { parentId: c.id })} />}
            {(access !== "viewer" || c.authorId === person.id) && (
              <button className="flex items-center gap-1.5 text-sm font-semibold text-accent" onClick={(e) => { e.stopPropagation(); void act(() => sendJson(`${path}/${c.id}`, "PATCH", { resolved: !c.resolved })); }}>
                {c.resolved ? <><RotateCcw size={15} aria-hidden />Reopen</> : <><Check size={16} aria-hidden />Resolve</>}
              </button>
            )}
          </li>
        ))}
      </ul>
      {!threads.length && !draft && <p className="mt-6 text-center text-sm text-muted">{resolved ? "No resolved comments." : "No open comments."}</p>}
    </>
  );
}

function Preview({ content }: { content: JSONContent }) {
  const editor = useEditor({ extensions, content: cleanContent(content), editable: false, immediatelyRender: false, editorProps: { attributes: { class: "folio-editor folio-preview" } } });
  return <div className="mt-4 max-h-[55dvh] overflow-y-auto rounded-xl border border-line bg-paper p-6"><EditorContent editor={editor} /></div>;
}

export function HistoryPanel({ documentId, beforeRestore, onRestored, onClose, canRestore }: { documentId: string; beforeRestore: () => Promise<boolean>; onRestored: () => Promise<void>; onClose: () => void; canRestore: boolean }) {
  const { notify } = useWorkspace();
  const path = `/api/documents/${documentId}/versions`;
  const [versions, setVersions] = useState<Version[]>();
  const [open, setOpen] = useState<{ version: Version; content: JSONContent }>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<Version[]>(path).then(setVersions, (e) => { setVersions([]); notify(messageOf(e), true); }); }, [path, notify]);
  const view = async (version: Version) => {
    try { setOpen({ version, content: (await api<{ content: JSONContent }>(`${path}/${version.id}`)).content }); }
    catch (e) { notify(messageOf(e), true); }
  };
  const restore = async () => {
    setBusy(true);
    try {
      if (!(await beforeRestore())) throw new Error("Save your current changes before restoring.");
      await api(`${path}/${open!.version.id}`, { method: "POST" });
      await onRestored();
      setVersions(await api<Version[]>(path));
      setOpen(undefined);
      notify("Version restored. The previous state is in the history too.");
    } catch (e) { notify(messageOf(e), true); } finally { setBusy(false); }
  };
  const when = (v: Version) => new Date(v.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return (
    <>
      <Header title="Version history" onClose={onClose} />
      <p className="mb-3 text-sm text-muted">Folio keeps a version every few minutes while people edit, up to 50.</p>
      <ul className="space-y-1">{versions?.map((v) => <li key={v.id}><button onClick={() => void view(v)} className="w-full rounded-lg px-3 py-2.5 text-left hover:bg-hover"><span className="block font-semibold">{when(v)}</span><span className="block truncate text-sm text-muted">{v.authorName ?? "Unknown"} · {v.title}</span></button></li>)}</ul>
      {!versions && <p className="text-sm text-muted">Loading…</p>}
      {versions?.length === 0 && <p className="mt-6 text-center text-sm text-muted">No earlier versions yet. Keep writing.</p>}
      {open && (
        <Dialog wide title={open.version.title} description={`${when(open.version)}, by ${open.version.authorName ?? "unknown"}`} onClose={() => setOpen(undefined)}>
          <Preview content={open.content} />
          {canRestore && <button className="btn-primary mt-4" disabled={busy} onClick={() => void restore()}><RotateCcw size={16} aria-hidden />{busy ? "Restoring…" : "Restore this version"}</button>}
        </Dialog>
      )}
    </>
  );
}

export function OutlinePanel({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const headings = useEditorState({ editor, selector: ({ editor: e }) => {
    const found: { pos: number; level: number; text: string }[] = [];
    e.state.doc.descendants((n, pos) => { if (n.type.name === "heading" && n.textContent.trim()) found.push({ pos, level: n.attrs.level, text: n.textContent }); return !n.isTextblock; });
    return found;
  } });
  return (
    <>
      <Header title="Outline" onClose={onClose} />
      <ul>{headings.map((h) => <li key={h.pos}><button style={{ paddingLeft: `${h.level * 0.75}rem` }} className={`w-full truncate rounded-lg py-1.5 pr-2 text-left text-sm hover:bg-hover ${h.level === 1 ? "font-bold" : ""}`} onClick={() => (editor.view.nodeDOM(h.pos) as HTMLElement | null)?.scrollIntoView({ block: "start", behavior: "smooth" })}>{h.text}</button></li>)}</ul>
      {!headings.length && <p className="mt-6 text-center text-sm text-muted">Add headings and they will appear here.</p>}
    </>
  );
}
