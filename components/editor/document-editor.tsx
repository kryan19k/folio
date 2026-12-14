"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Placeholder } from "@tiptap/extensions";
import { Collaboration } from "@tiptap/extension-collaboration";
import { CollaborationCaret } from "@tiptap/extension-collaboration-caret";
import "katex/dist/katex.min.css";
import { DropdownMenu, Popover } from "radix-ui";
import { ChevronLeft, CloudAlert, CloudCheck, CloudUpload, Copy, Download, FileCog, Ellipsis, FileClock, Keyboard, ListTree, MessageSquare, PanelLeft, Pencil, PencilLine, Plus, Printer, Search, Star, Trash2, Users } from "lucide-react";
import { RequestError, api, messageOf, sendJson } from "@/lib/api";
import type { SaveState } from "@/lib/autosave";
import { FIELD } from "@/lib/collab";
import { extensions } from "@/lib/editor-schema";
import { Highlights, highlightKey } from "@/lib/editor-highlights";
import { Pagination, layoutPages, measurePage, printCss } from "@/lib/pagination";
import { Suggesting, listSuggestions } from "@/lib/suggestions";
import type { Comment, DocumentSummary, FolioDocument, Live, PageSetup } from "@/lib/types";
import { Avatar, Dialog, avatarColor } from "@/components/ui";
import { useWorkspace } from "@/components/workspace/workspace";
import { CommentsPanel, HistoryPanel, OutlinePanel, type Draft } from "./panels";
import { DrawingDialog, EquationDialog, Footnotes, PageSetupDialog, focusFootnote, type Target } from "./insert";
import { DocumentSession } from "./session";
import { FindBar } from "./find-bar";
import { SharePanel } from "./share-panel";
import { Toolbar, ensureTail } from "./toolbar";

const UNTITLED = "Untitled document";
const STATUS: Record<SaveState, { label: string; icon: typeof CloudCheck; className: string }> = {
  saved: { label: "Saved", icon: CloudCheck, className: "text-good" },
  unsaved: { label: "Editing…", icon: CloudUpload, className: "text-muted" },
  saving: { label: "Saving…", icon: CloudUpload, className: "text-muted" },
  error: { label: "Not saved", icon: CloudAlert, className: "text-bad" },
  conflict: { label: "Conflict", icon: CloudAlert, className: "text-bad" },
};
const SHORTCUTS = [
  ["Bold, italic, underline", "Ctrl B / I / U"], ["Strikethrough", "Ctrl Shift S"], ["Heading 1, 2, 3", "Ctrl Alt 1 / 2 / 3"], ["Normal text", "Ctrl Alt 0"],
  ["Numbered, bulleted, checklist", "Ctrl Shift 7 / 8 / 9"], ["Align left, center, right, justify", "Ctrl Shift L / E / R / J"], ["Link", "Ctrl K"], ["Comment", "Ctrl Alt M"],
  ["Find and replace", "Ctrl F"], ["Save now", "Ctrl S"], ["Undo, redo", "Ctrl Z / Ctrl Y"],
];
const countWords = (text: string) => text.match(/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
type Panel = "comments" | "history" | "outline" | null;

export function DocumentEditor({ document: doc, reload }: { document: FolioDocument; reload: () => Promise<void> }) {
  const workspace = useWorkspace();
  const { person, update, notify, guardRef, go } = workspace;
  const summary = workspace.documents.find((d) => d.id === doc.id);
  const trashed = summary?.trashed ?? doc.trashed;
  const [access, setAccess] = useState(doc.access);
  const [lost, setLost] = useState("");
  const canEdit = access !== "viewer" && !trashed && !lost;

  const [title, setTitle] = useState(doc.title);
  const [status, setStatus] = useState<{ state: SaveState; message?: string }>({ state: "saved" });
  const [people, setPeople] = useState<Live["people"]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [activeComment, setActiveComment] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [finding, setFinding] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const discard = useRef(false);
  const [suggesting, setSuggesting] = useState(false);
  const [page, setPage] = useState(doc.page);
  const [pageSetup, setPageSetup] = useState(false);
  const [dialog, setDialog] = useState<{ kind: "equation" | "drawing"; target: Target } | null>(null);

  const [session] = useState(() => new DocumentSession(doc, canEdit, {
    onState: (state, message) => setStatus({ state, message }), onTitle: setTitle, onSaved: (change) => update(doc.id, change),
  }));
  const { autosave, path } = session;

  const refuse = useCallback(() => notify("Suggestions cover text only. Switch to Editing to change formatting, pictures or layout.", true), [notify]);
  const insertImage = useCallback(async (file: File) => {
    if (session.suggesting) return refuse();
    try {
      const { uploadImage } = await import("@/lib/convert");
      const src = await uploadImage(doc.id, file);
      const { editor } = session;
      if (!editor || editor.isDestroyed) return;
      editor.chain().focus().insertContentAt(editor.state.selection.to, { type: "image", attrs: { src, alt: file.name.replace(/\.[^.]+$/, "") } }).run();
      ensureTail(editor);
    } catch (e) { notify(messageOf(e), true); }
  }, [doc.id, notify, refuse, session]);
  const takeImages = (data: DataTransfer | null) => {
    const images = [...(data?.files ?? [])].filter((f) => f.type.startsWith("image/"));
    images.forEach((f) => void insertImage(f));
    return images.length > 0;
  };

  const editor = useEditor({
    extensions: [
      ...extensions.map((e) => e.name === "inlineMath" || e.name === "blockMath" ? e.configure({ onClick: (node: { attrs: Record<string, string> }, pos: number) => {
        if (session.editor?.isEditable) setDialog({ kind: "equation", target: { pos, type: e.name, value: node.attrs.latex } });
      } }) : e),
      Collaboration.configure({ fragment: session.ydoc.getXmlFragment(FIELD) }),
      CollaborationCaret.configure({ provider: session.live, user: { name: person.name, color: avatarColor(person.name) } }),
      Suggesting.configure({ isOn: () => session.suggesting, author: person, onRefused: refuse }),
      Pagination, Highlights, Placeholder.configure({ placeholder: "Start writing…" }),
    ],
    editable: canEdit,
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "folio-editor", "aria-label": "Document content", role: "textbox", "aria-multiline": "true", spellcheck: "true" },
      handlePaste: (view, e) => view.editable && !e.clipboardData?.getData("text/html") && takeImages(e.clipboardData),
      handleDrop: (view, e, _slice, moved) => {
        if (moved || !view.editable || !takeImages(e.dataTransfer)) return false;
        e.preventDefault();
        return true;
      },
      handleClickOn: (view, _pos, node, nodePos) => {
        if (node.type.name !== "footnote" || !session.editor) return false;
        focusFootnote(session.editor, nodePos);
        return true;
      },
      handleDoubleClickOn: (view, _pos, node, pos) => {
        if (node.type.name !== "drawing" || !view.editable) return false;
        setDialog({ kind: "drawing", target: { pos, type: "drawing", value: node.attrs.shapes } });
        return true;
      },
    },
  });
  useEffect(() => { session.attach(editor); }, [session, editor]);
  useEffect(() => { session.setMode(canEdit, suggesting); }, [session, suggesting, canEdit]);
  useEffect(() => { if (editor && editor.isEditable !== canEdit) editor.setEditable(canEdit, false); }, [editor, canEdit]);

  const loadComments = useCallback(() => api<Comment[]>(`${path}/comments`).then(setComments, () => {}), [path]);

  // Heartbeat: who is here, what they changed, and any new comments.
  useEffect(() => {
    let stopped = false, busy = false, again = false, timer: ReturnType<typeof setTimeout>, seenComments = "";
    const beat = async () => {
      if (busy) { again = true; return; }
      busy = true;
      clearTimeout(timer);
      try {
        const live = await api<Live>(`${path}/live`, { method: "POST" });
        if (stopped) return;
        setLost("");
        setAccess(live.access);
        setPeople(live.people);
        setPage((p) => JSON.stringify(p) === JSON.stringify(live.page) ? p : live.page);
        void session.live.join(live.liveKey);
        if (live.comments !== seenComments) { seenComments = live.comments; void loadComments(); }
        // A save in progress, or a conflict the user has to settle, handles differences itself.
        if (live.revision > autosave.revision && !autosave.saving && autosave.state !== "conflict") await session.pull();
      } catch (e) {
        if (!stopped && e instanceof RequestError && (e.status === 404 || e.status === 401)) setLost(messageOf(e));
      }
      busy = false;
      if (again && !stopped) { again = false; void beat(); } else schedule();
    };
    session.listen({
      onCheck: () => void beat(),
      onReplaced: () => void autosave.flush().then((saved) => { if (saved && !stopped) void reload(); }),
    });
    const schedule = () => { clearTimeout(timer); if (!stopped && document.visibilityState === "visible") timer = setTimeout(beat, 3000); };
    void beat();
    document.addEventListener("visibilitychange", schedule);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", schedule); };
  }, [autosave, loadComments, path, reload, session]);
  // Waits a moment, because React may mount a component twice in development.
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { clearTimeout(closing.current); return () => { closing.current = setTimeout(() => session.live.close(), 50); }; }, [session]);

  // Comment anchors follow the text and are never written into the document.
  useEffect(() => {
    if (!editor) return;
    const quotes = comments.filter((c) => !c.parentId && !c.resolved && c.quote).map((c) => ({ id: c.id, quote: c.quote!, position: c.position ?? 0 }));
    if (draft?.quote) quotes.push({ id: "draft", quote: draft.quote, position: draft.position ?? 0 });
    editor.view.dispatch(editor.state.tr.setMeta(highlightKey, { quotes, activeQuote: draft ? "draft" : activeComment }));
  }, [editor, comments, draft, activeComment]);

  const startComment = useCallback(() => {
    if (!editor) return;
    const { from, to, $from } = editor.state.selection;
    // Anchors to the selected text of the first block; with no selection the comment is on the whole document.
    const quote = from === to ? "" : editor.state.doc.textBetween(from, Math.max(from, Math.min(to, $from.end())), undefined, "￼").slice(0, 300).toWellFormed();
    setDraft(quote.trim() ? { quote, position: from } : {});
    setPanel("comments");
  }, [editor]);

  useEffect(() => {
    const leave = async () => {
      if (await autosave.flush()) return true;
      if (!confirm("Your latest changes are not saved. Leave and discard them?")) return false;
      discard.current = true;
      return true;
    };
    const beforeUnload = (e: BeforeUnloadEvent) => { if (autosave.dirty && !discard.current) e.preventDefault(); };
    const keydown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === "s" && !e.shiftKey) { e.preventDefault(); void autosave.flush(); }
      else if (key === "f" && !e.shiftKey) { e.preventDefault(); setFinding(true); }
      else if (key === "k" && session.editor?.isFocused && session.editor.isEditable) { e.preventDefault(); setLinkOpen(true); }
      else if (e.altKey && e.code === "KeyM") { e.preventDefault(); startComment(); }
    };
    guardRef.current = leave;
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("keydown", keydown);
    return () => {
      if (guardRef.current === leave) guardRef.current = null;
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("keydown", keydown);
      if (!discard.current) void autosave.flush(); // browser Back leaves without asking
    };
  }, [autosave, guardRef, session, startComment]);

  // Pages are laid out by measuring, after every change to the text, the window or the setup.
  const main = useRef<HTMLElement>(null), notes = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [sheets, setSheets] = useState({ pages: 1, fill: 0 });
  const paged = room < 640 ? null : page; // phones read better without sheets
  useEffect(() => {
    if (!editor || !main.current) return;
    let frame = 0;
    const layout = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => {
      if (editor.isDestroyed || editor.view.composing) return;
      const next = layoutPages(editor, paged, notes.current);
      setSheets((s) => s.pages === next.pages && s.fill === next.fill ? s : next);
    }); };
    const observer = new ResizeObserver(() => { setRoom(main.current?.clientWidth ?? 0); layout(); });
    for (const el of [main.current, editor.view.dom, notes.current]) if (el) observer.observe(el);
    editor.on("update", layout);
    layout();
    return () => { cancelAnimationFrame(frame); observer.disconnect(); editor.off("update", layout); };
  }, [editor, paged, zoom]);

  useEffect(() => { document.title = `${title || UNTITLED} · Folio`; }, [title]);

  const count = useEditorState({ editor, selector: ({ editor: e }) => {
    if (!e) return { words: 0, characters: 0, selected: 0 };
    const { from, to } = e.state.selection;
    const text = e.state.doc.textBetween(0, e.state.doc.content.size, "\n", " ");
    return { words: countWords(text), characters: text.replace(/\n/g, "").length, selected: from === to ? 0 : countWords(e.state.doc.textBetween(from, to, "\n", " ")) };
  } });

  const suggestions = useEditorState({ editor, selector: ({ editor: e }) => e ? listSuggestions(e.state.doc).length : 0 }) ?? 0;

  const exportAs = async (kind: "docx" | "html" | "txt") => {
    if (!editor) return;
    try {
      const convert = await import("@/lib/convert");
      const data = kind === "docx" ? await convert.exportDocx(session.title, editor.getJSON(), page)
        : kind === "html" ? await convert.exportHtml(session.title, editor.getHTML())
        : convert.exportText(editor.getJSON());
      convert.download(`${session.title}.${kind}`, data);
    } catch { notify("The download could not be created. Please try again.", true); }
  };
  const saveCopy = async () => {
    try {
      const copy = await sendJson<DocumentSummary>("/api/documents", "POST", { title: `${session.title.slice(0, 105)} (my copy)`.toWellFormed(), content: session.content });
      discard.current = true;
      guardRef.current = null;
      await workspace.refresh();
      await go(`/documents/${copy.id}`);
    } catch (e) { notify(messageOf(e), true); }
  };
  const restored = async () => { session.live.announce(); await reload(); };
  const commentsChanged = async () => { session.live.announce(); await loadComments(); };
  const savePage = async (next: PageSetup | null) => {
    try { await sendJson(`${path}/state`, "PATCH", { page: next }); setPage(next); setPageSetup(false); session.live.announce(); }
    catch (e) { notify(messageOf(e), true); }
  };
  const insert = (what: "footnote" | "equation" | "drawing") => {
    if (suggesting) return refuse();
    if (what !== "footnote") { setTimeout(() => setDialog({ kind: what, target: null }), 0); return; } // after the menu has given up focus
    if (!editor) return;
    const { from } = editor.state.selection;
    editor.chain().focus().insertContentAt(editor.state.selection.to, { type: "footnote" }).run();
    const at = editor.state.doc.nodeAt(editor.state.selection.from - 1)?.type.name === "footnote" ? editor.state.selection.from - 1 : from;
    focusFootnote(editor, at);
  };
  const togglePanel = (next: Panel) => { setPanel(panel === next ? null : next); setDraft(null); };
  const onPageClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const comment = target.closest<HTMLElement>("[data-comment]")?.dataset.comment;
    if (comment && comment !== "draft") { setActiveComment(comment); setPanel("comments"); }
    const link = target.closest("a");
    if (link && (!canEdit || e.ctrlKey || e.metaKey)) { e.preventDefault(); window.open(link.href, "_blank", "noopener,noreferrer"); }
  };

  const { label, icon: StatusIcon, className } = STATUS[status.state];
  const others = people.filter((p) => p.id !== person.id);
  const openComments = comments.filter((c) => !c.parentId && !c.resolved).length + suggestions;
  const size = paged && measurePage(paged);
  const fit = size ? Math.min(1, (room - 32) / size.width) : 1;
  const separator = <DropdownMenu.Separator className="my-1 h-px bg-line" />;
  return (
    <div className="print-flow flex h-full flex-col">
      <header className="no-print px-3 pt-3 md:px-5">
        <div className="flex min-h-10 items-center gap-1.5 sm:gap-2.5">
          <button className="icon-btn lg:hidden" onClick={async () => { if (await go("/documents")) workspace.setView(access === "owner" ? "all" : "shared"); }} aria-label="Back to documents"><ChevronLeft size={20} /></button>
          <button className="icon-btn max-lg:hidden" onClick={() => workspace.setListOpen(!workspace.listOpen)} aria-label={workspace.listOpen ? "Hide document list" : "Show document list"}>{workspace.listOpen ? <ChevronLeft size={20} /> : <PanelLeft size={19} />}</button>
          <span className="text-[15px] whitespace-nowrap text-muted max-2xl:hidden">{access === "owner" ? "My Documents" : "Shared with Me"}&nbsp; /</span>
          <div className="min-w-0 flex-1">
            {canEdit ? (
              <input aria-label="Document title" value={title} maxLength={120} className="w-full truncate rounded-md bg-transparent px-1.5 py-1 font-bold hover:bg-hover"
                onChange={(e) => { setTitle(e.target.value); session.setTitle(e.target.value.trim() || UNTITLED); }}
                onBlur={() => { if (!title.trim()) setTitle(UNTITLED); }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); editor?.commands.focus("start"); } }} />
            ) : <h1 className="truncate px-1.5 font-bold" title={title}>{title}</h1>}
          </div>
          {canEdit && <span role="status" aria-live="polite" className={`flex items-center gap-1.5 text-sm whitespace-nowrap ${className}`}><StatusIcon size={18} aria-hidden /><span className="max-sm:sr-only">{label}</span></span>}
          {others.length > 0 && (
            <div className="flex items-center -space-x-2 max-sm:hidden" role="group" aria-label="Also here now">
              {others.slice(0, 3).map((p) => <span key={p.id} className="rounded-full ring-2 ring-paper"><Avatar name={p.name} /></span>)}
              {others.length > 3 && <span className="rounded-full bg-accent-soft px-2 py-1.5 text-sm font-semibold text-accent ring-2 ring-paper">+{others.length - 3}</span>}
            </div>
          )}
          <button className={`icon-btn relative ${panel === "comments" ? "bg-accent-soft text-accent" : ""}`} aria-label={`Comments and suggestions, ${openComments} open`} aria-pressed={panel === "comments"} onClick={() => togglePanel("comments")}>
            <MessageSquare size={19} />{openComments > 0 && <span className="absolute -top-0.5 -right-0.5 rounded-full bg-primary px-1.5 text-[11px] font-bold text-white">{openComments}</span>}
          </button>
          {canEdit && (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger className={`btn px-2.5 ${suggesting ? "border-accent bg-accent-soft text-accent" : ""}`} aria-label={`Mode: ${suggesting ? "Suggesting" : "Editing"}`}>{suggesting ? <PencilLine size={17} aria-hidden /> : <Pencil size={17} aria-hidden />}<span className="max-xl:hidden">{suggesting ? "Suggesting" : "Editing"}</span></DropdownMenu.Trigger>
              <DropdownMenu.Portal><DropdownMenu.Content className="menu w-64" align="end" sideOffset={6}>
                {([[false, "Editing", "Change the document directly", Pencil], [true, "Suggesting", "Edits wait for approval", PencilLine]] as const).map(([value, name, hint, Icon]) => (
                  <DropdownMenu.Item key={name} className={`menu-item ${suggesting === value ? "bg-accent-soft" : ""}`} onSelect={() => setSuggesting(value)}><Icon size={17} className="text-accent" /><span><span className="block font-semibold">{name}</span><span className="block text-muted">{hint}</span></span></DropdownMenu.Item>
                ))}
              </DropdownMenu.Content></DropdownMenu.Portal>
            </DropdownMenu.Root>
          )}
          {access === "owner" && !trashed && (
            <Popover.Root>
              <Popover.Trigger className="btn-primary max-sm:px-3"><Users size={18} aria-hidden /><span className="max-sm:sr-only">Share</span></Popover.Trigger>
              <Popover.Portal><Popover.Content align="end" sideOffset={14} className="menu w-[calc(100vw-1.5rem)] max-w-100 rounded-2xl p-5" aria-label="Share document"><SharePanel documentId={doc.id} title={title} onChanged={() => session.live.announce()} /></Popover.Content></Popover.Portal>
            </Popover.Root>
          )}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className="icon-btn" aria-label="Document options"><Ellipsis size={20} /></DropdownMenu.Trigger>
            <DropdownMenu.Portal><DropdownMenu.Content className="menu w-60" align="end" sideOffset={6}>
              <DropdownMenu.Item className="menu-item" onSelect={() => void workspace.create({})}><Plus size={16} />New document</DropdownMenu.Item>
              <DropdownMenu.Item className="menu-item" onSelect={() => void workspace.duplicate(doc.id)}><Copy size={16} />Make a copy</DropdownMenu.Item>
              {summary && <DropdownMenu.Item className="menu-item" onSelect={() => void workspace.setFavorite(summary, !summary.favorite)}><Star size={16} fill={summary.favorite ? "currentColor" : "none"} />{summary.favorite ? "Remove from favorites" : "Add to favorites"}</DropdownMenu.Item>}
              {separator}
              <DropdownMenu.Item className="menu-item" onSelect={() => void exportAs("docx")}><Download size={16} />Download as Word</DropdownMenu.Item>
              <DropdownMenu.Item className="menu-item" onSelect={() => void exportAs("html")}><Download size={16} />Download as web page</DropdownMenu.Item>
              <DropdownMenu.Item className="menu-item" onSelect={() => void exportAs("txt")}><Download size={16} />Download as plain text</DropdownMenu.Item>
              <DropdownMenu.Item className="menu-item" onSelect={() => setTimeout(() => window.print(), 100)}><Printer size={16} />Print or save as PDF</DropdownMenu.Item>
              {separator}
              <DropdownMenu.Item className="menu-item" onSelect={() => setFinding(true)}><Search size={16} />{canEdit ? "Find and replace" : "Find"}</DropdownMenu.Item>
              {canEdit && <DropdownMenu.Item className="menu-item" onSelect={() => setTimeout(() => setPageSetup(true), 0)}><FileCog size={16} />Page setup</DropdownMenu.Item>}
              <DropdownMenu.Item className="menu-item" onSelect={() => togglePanel("outline")}><ListTree size={16} />Outline</DropdownMenu.Item>
              {access !== "viewer" && <DropdownMenu.Item className="menu-item" onSelect={() => togglePanel("history")}><FileClock size={16} />Version history</DropdownMenu.Item>}
              <DropdownMenu.Item className="menu-item" onSelect={() => setShortcuts(true)}><Keyboard size={16} />Keyboard shortcuts</DropdownMenu.Item>
              {access === "owner" && !trashed && <>{separator}<DropdownMenu.Item className="menu-item text-bad" onSelect={() => void workspace.setTrashed(doc.id, true)}><Trash2 size={16} />Move to trash</DropdownMenu.Item></>}
            </DropdownMenu.Content></DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
        {canEdit && editor && <div className="mt-2"><Toolbar editor={editor} onImage={insertImage} onComment={startComment} onInsert={insert} linkOpen={linkOpen} setLinkOpen={setLinkOpen} /></div>}
        {!canEdit && (
          <p className="mt-2 flex flex-wrap items-center gap-3 rounded-xl bg-accent-soft px-4 py-2.5 text-sm">
            {trashed ? "This document is in the trash." : `Shared by ${doc.ownerName}. You can view and comment.`}
            {trashed && summary && <><button className="font-semibold text-accent underline" onClick={() => void workspace.setTrashed(doc.id, false)}>Restore</button><button className="font-semibold text-bad underline" onClick={() => void workspace.destroy(summary)}>Delete forever</button></>}
          </p>
        )}
        {lost && <p role="alert" className="mt-2 rounded-xl bg-bad-soft px-4 py-2.5 text-sm text-bad">{lost} Copy anything you need before leaving this page.</p>}
        {(status.state === "error" || status.state === "conflict") && (
          <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-bad-soft px-4 py-2 text-sm">
            <span className="mr-auto text-bad">{status.message}{status.state === "conflict" && " Autosave is paused so nothing gets overwritten."}</span>
            <button className="btn h-9" onClick={() => void saveCopy()}>Save mine as a copy</button>
            {status.state === "error" ? <button className="btn h-9" onClick={() => void autosave.flush()}>Retry</button>
              : <button className="btn h-9" onClick={() => { if (confirm("Discard your unsaved changes and load the latest version?")) { discard.current = true; location.reload(); } }}>Load latest</button>}
          </div>
        )}
        {finding && editor && <FindBar editor={editor} onClose={() => setFinding(false)} />}
      </header>
      <div className="print-flow flex min-h-0 flex-1">
        <main ref={main} className={`print-flow min-w-0 flex-1 overflow-auto ${paged ? "bg-canvas" : ""}`}>
          <style>{printCss(page)}</style>
          <div onClick={onPageClick} className={paged ? "print-flow folio-sheet relative mx-auto my-6 border border-line bg-paper shadow-sm" : "print-flow mx-auto max-w-[820px] px-5 py-8 md:px-9"}
            style={size ? { zoom: zoom * fit, boxSizing: "content-box", width: size.width - size.left - size.right, padding: `${size.top}px ${size.right}px 0 ${size.left}px` } : { zoom }}>
            {size && <div className="no-print folio-sheet-edge folio-sheet-header absolute inset-x-0 top-0" style={{ height: size.top, paddingLeft: size.left, paddingRight: size.right }}><div>{paged.header}</div></div>}
            <EditorContent editor={editor} />
            <div ref={notes}>{editor && <Footnotes editor={editor} readOnly={!canEdit || suggesting} />}</div>
            {size && <div className="no-print" style={{ paddingTop: sheets.fill, marginInline: `${-size.left}px ${-size.right}px` }} onClick={() => editor?.commands.focus("end")}>
              <div className="folio-sheet-edge folio-sheet-footer" style={{ height: size.bottom, paddingLeft: size.left, paddingRight: size.right }}><div>{paged.footer}</div><div>{paged.numbers && sheets.pages}</div></div>
            </div>}
          </div>
        </main>
        {panel && editor && (
          <aside className="no-print w-80 shrink-0 overflow-y-auto border-l border-line bg-panel p-4 max-lg:fixed max-lg:inset-y-0 max-lg:right-0 max-lg:z-30 max-lg:w-full max-lg:max-w-90 max-lg:shadow-2xl">
            {panel === "comments" && <CommentsPanel documentId={doc.id} editor={editor} comments={comments} canEdit={canEdit} reload={commentsChanged} draft={draft} setDraft={setDraft} active={activeComment} setActive={setActiveComment} access={access} startComment={startComment} onClose={() => togglePanel(null)} />}
            {panel === "history" && <HistoryPanel documentId={doc.id} beforeRestore={() => autosave.flush()} onRestored={restored} onClose={() => togglePanel(null)} canRestore={canEdit} />}
            {panel === "outline" && <OutlinePanel editor={editor} onClose={() => togglePanel(null)} />}
          </aside>
        )}
      </div>
      <footer className="no-print flex items-center justify-between border-t border-line px-5 py-1.5 text-sm text-muted">
        <span>{paged && `${sheets.pages} ${sheets.pages === 1 ? "page" : "pages"} · `}{count?.selected ? `${count.selected} of ` : ""}{count?.words.toLocaleString()} words, {count?.characters.toLocaleString()} characters</span>
        <select aria-label="Zoom" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="rounded-md bg-transparent px-1 py-1 hover:bg-hover">{[0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2].map((z) => <option key={z} value={z}>{Math.round(z * 100)}%</option>)}</select>
      </footer>
      {pageSetup && <PageSetupDialog page={page} onSave={savePage} onClose={() => setPageSetup(false)} />}
      {dialog && editor && (dialog.kind === "equation" ? <EquationDialog editor={editor} target={dialog.target} onClose={() => setDialog(null)} onError={(m) => notify(m, true)} />
        : <DrawingDialog editor={editor} target={dialog.target} onClose={() => setDialog(null)} onError={(m) => notify(m, true)} />)}
      {shortcuts && (
        <Dialog title="Keyboard shortcuts" description="On a Mac, use Command instead of Ctrl." onClose={() => setShortcuts(false)}>
          <dl className="mt-4 divide-y divide-line text-sm">{SHORTCUTS.map(([what, keys]) => <div key={what} className="flex justify-between gap-4 py-2"><dt>{what}</dt><dd className="text-right font-medium text-muted">{keys}</dd></div>)}</dl>
        </Dialog>
      )}
    </div>
  );
}
