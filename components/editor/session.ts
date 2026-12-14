import type { Editor } from "@tiptap/react";
import * as Y from "yjs";
import { RequestError, api, messageOf, sendJson } from "@/lib/api";
import { Autosave, type SaveState } from "@/lib/autosave";
import { SERVER, fromBase64, openHistory, readContent, toBase64 } from "@/lib/collab";
import { LiveChannel } from "@/lib/live";
import type { DocumentSummary, FolioDocument } from "@/lib/types";
import { MAX_COLLAB_STATE } from "@/lib/validation";

type Events = {
  onState: (state: SaveState, message?: string) => void;
  onTitle: (title: string) => void;
  onSaved: (change: Partial<DocumentSummary>) => void;
};
type Signals = {
  /** Someone changed sharing, comments or page setup. */
  onCheck: () => void;
  /** The stored history was replaced, for example by a restore, so this session cannot continue. */
  onReplaced: () => void;
};

/** One open document: its shared history, the live channel, and saving. */
export class DocumentSession {
  readonly path: string;
  readonly autosave: Autosave<null>;
  readonly ydoc: Y.Doc;
  readonly live: LiveChannel;
  editor: Editor | null = null;
  title: string;
  /** While on, edits made here become suggestions. */
  suggesting = false;
  private signals?: Signals;
  private baseTitle: string;
  private readonly documentId: string;
  private readonly epoch: number;

  constructor(document: FolioDocument, private canEdit: boolean, private events: Events) {
    this.documentId = document.id;
    this.path = `/api/documents/${document.id}`;
    this.title = this.baseTitle = document.title;
    this.epoch = document.collabEpoch;
    this.ydoc = openHistory(document.content, document.collabState);
    this.live = new LiveChannel(this.ydoc, this.epoch, () => this.canEdit, () => this.signals?.onCheck());
    this.autosave = new Autosave<null>({ revision: document.revision, onState: events.onState, save: (_, revision) => this.save(revision) });
    this.ydoc.on("update", (_update: Uint8Array, origin: unknown) => {
      if (origin !== SERVER && origin !== this.live && this.canEdit) this.autosave.change(null);
    });
  }

  get content() { return readContent(this.ydoc); }
  attach(editor: Editor | null) { this.editor = editor; }
  listen(signals: Signals) { this.signals = signals; }
  setMode(canEdit: boolean, suggesting: boolean) { this.canEdit = canEdit; this.suggesting = canEdit && suggesting; }
  setTitle(title: string) { this.title = title; this.autosave.change(null); }

  /** Pictures pasted from another document are stored again here, so they outlive it and are visible to everyone with access. */
  private async adoptImages() {
    const { editor } = this;
    if (!editor || editor.isDestroyed) return;
    const foreign = new Set<string>();
    editor.state.doc.descendants((n) => { const { src } = n.attrs; if (typeof src === "string" && src.startsWith("/api/documents/") && !src.startsWith(this.path)) foreign.add(src); });
    for (const src of foreign) {
      try {
        const { uploadImage } = await import("@/lib/convert");
        const response = await fetch(src);
        if (!response.ok) continue;
        const own = await uploadImage(this.documentId, await response.blob());
        if (editor.isDestroyed) return;
        const { tr, doc } = editor.state;
        doc.descendants((n, pos) => { if (n.attrs.src === src) tr.setNodeAttribute(pos, "src", own); });
        editor.view.dispatch(tr.setMeta("direct", true));
      } catch { /* the original address keeps working; the next save tries again */ }
    }
  }

  private async save(expectedRevision: number) {
    await this.adoptImages();
    const { title } = this;
    const state = toBase64(Y.encodeStateAsUpdate(this.ydoc));
    // A history too long to store is dropped: the text is kept and a fresh history starts.
    const compact = state.length > MAX_COLLAB_STATE;
    try {
      const saved = await sendJson<DocumentSummary>(this.path, "PATCH", { title, content: this.content, expectedRevision, ...(!compact && { collabState: state }) });
      this.baseTitle = title;
      this.events.onSaved({ title: saved.title, updatedAt: saved.updatedAt, updatedByName: saved.updatedByName });
      if (compact) this.signals?.onReplaced();
      return { ok: true as const, revision: saved.revision };
    } catch (e) {
      if (!(e instanceof RequestError && e.status === 409)) return { ok: false as const, conflict: false, message: messageOf(e) };
      const latest = await api<FolioDocument>(this.path);
      if (latest.collabEpoch !== this.epoch) return { ok: false as const, conflict: true, message: "This document was replaced while you were editing, for example by restoring a version." };
      this.adopt(latest);
      return { ok: false as const, rebased: latest.revision };
    }
  }

  private adopt(latest: FolioDocument) {
    if (latest.collabState) Y.applyUpdate(this.ydoc, fromBase64(latest.collabState), SERVER);
    if (this.title === this.baseTitle && latest.title !== this.title) { this.title = latest.title; this.events.onTitle(latest.title); }
    this.baseTitle = latest.title;
  }

  /** Brings in what others saved: titles, and any text the live channel missed. */
  async pull() {
    const latest = await api<FolioDocument>(this.path);
    if (this.autosave.saving || latest.revision <= this.autosave.revision) return;
    if (latest.collabEpoch !== this.epoch) {
      if (this.autosave.dirty) void this.autosave.flush(); // the save explains the conflict
      else this.signals?.onReplaced();
      return;
    }
    this.adopt(latest);
    this.autosave.rebase(latest.revision);
    this.events.onSaved({ title: latest.title, updatedAt: latest.updatedAt, updatedByName: latest.updatedByName });
  }
}
