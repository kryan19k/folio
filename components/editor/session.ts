import type { Editor, JSONContent } from "@tiptap/react";
import type { Node } from "@tiptap/pm/model";
import { RequestError, api, messageOf, sendJson } from "@/lib/api";
import { Autosave, type SaveState } from "@/lib/autosave";
import { cleanContent, schema } from "@/lib/editor-schema";
import { mergeDocuments } from "@/lib/merge";
import type { DocumentSummary, FolioDocument } from "@/lib/types";

// Same schema on both sides, so equal blocks always serialize identically.
const normalize = (content: JSONContent): JSONContent => schema.nodeFromJSON(cleanContent(content)).toJSON();

/** Replaces only what differs, so the reader's cursor and scroll position survive. */
function applyContent(editor: Editor, content: JSONContent) {
  const next = editor.schema.nodeFromJSON(content), { doc, tr } = editor.state;
  const start = doc.content.findDiffStart(next.content);
  if (start === null) return;
  let { a, b } = doc.content.findDiffEnd(next.content)!;
  const overlap = start - Math.min(a, b);
  if (overlap > 0) { a += overlap; b += overlap; }
  editor.view.dispatch(tr.replace(start, a, next.slice(start, b)).setMeta("addToHistory", false).setMeta("remote", true));
}

type Events = { onState: (state: SaveState, message?: string) => void; onTitle: (title: string) => void; onSaved: (change: Partial<DocumentSummary>) => void };

/** One open document: what the server last had, what the user has now, and how the two meet. */
export class DocumentSession {
  private readonly documentId: string;
  readonly path: string;
  readonly autosave: Autosave<null>;
  editor: Editor | null = null;
  title: string;
  private node: Node;
  private base: { title: string; content: JSONContent };

  constructor(document: FolioDocument, private events: Events) {
    this.documentId = document.id;
    this.path = `/api/documents/${document.id}`;
    this.title = document.title;
    this.base = { title: document.title, content: normalize(document.content) };
    this.node = schema.nodeFromJSON(this.base.content);
    this.autosave = new Autosave<null>({ revision: document.revision, onState: events.onState, save: (_, revision) => this.save(revision) });
  }

  get initialContent() { return this.base.content; }
  get content() { return normalize(this.node.toJSON()); }

  attach(editor: Editor | null) { this.editor = editor; }
  setTitle(title: string) { this.title = title; this.autosave.change(null); }
  edited(node: Node, remote: boolean) { this.node = node; if (!remote) this.autosave.change(null); }

  /** Pictures pasted from another document are stored again here, so they outlive it and are visible to everyone with access. */
  private async adoptImages() {
    const foreign = new Set<string>();
    this.node.descendants((n) => { const src = n.attrs.src; if (typeof src === "string" && src.startsWith("/api/documents/") && !src.startsWith(this.path)) foreign.add(src); });
    for (const src of foreign) {
      try {
        const { uploadImage } = await import("@/lib/convert");
        const response = await fetch(src);
        if (!response.ok) continue;
        const own = await uploadImage(this.documentId, await response.blob());
        if (!this.editor || this.editor.isDestroyed) return;
        const { tr, doc } = this.editor.state;
        doc.descendants((n, pos) => { if (n.attrs.src === src) tr.setNodeAttribute(pos, "src", own); });
        this.editor.view.dispatch(tr.setMeta("addToHistory", false).setMeta("remote", true));
      } catch { /* the original address keeps working; the next save tries again */ }
    }
  }

  private async save(expectedRevision: number) {
    await this.adoptImages();
    const sent = { title: this.title, content: this.content };
    try {
      const saved = await sendJson<DocumentSummary>(this.path, "PATCH", { ...sent, expectedRevision });
      this.base = sent;
      this.events.onSaved({ title: saved.title, updatedAt: saved.updatedAt, updatedByName: saved.updatedByName });
      return { ok: true as const, revision: saved.revision };
    } catch (e) {
      if (!(e instanceof RequestError && e.status === 409)) return { ok: false as const, conflict: false, message: messageOf(e) };
      const latest = await api<FolioDocument>(this.path);
      return this.adopt(latest) ? { ok: false as const, rebased: latest.revision } : { ok: false as const, conflict: true, message: messageOf(e) };
    }
  }

  /** Folds a newer server copy into the draft. False means both sides changed the same block. */
  private adopt(latest: FolioDocument) {
    const theirs = normalize(latest.content);
    const merged = mergeDocuments(this.base.content, this.content, theirs);
    if (!merged) return false;
    if (this.title === this.base.title) { this.title = latest.title; this.events.onTitle(latest.title); }
    if (this.editor && !this.editor.isDestroyed) { applyContent(this.editor, merged); this.node = this.editor.state.doc; }
    else this.node = schema.nodeFromJSON(merged);
    this.base = { title: latest.title, content: theirs };
    return true;
  }

  /** Brings in someone else's saved changes. Returns the fetched document, or null if a save is handling it. */
  async pull(): Promise<{ latest: FolioDocument; merged: boolean } | null> {
    const latest = await api<FolioDocument>(this.path);
    if (this.autosave.saving || latest.revision <= this.autosave.revision) return null;
    const merged = this.adopt(latest);
    if (merged) {
      this.autosave.rebase(latest.revision);
      this.events.onSaved({ title: latest.title, updatedAt: latest.updatedAt, updatedByName: latest.updatedByName });
    }
    return { latest, merged };
  }
}
