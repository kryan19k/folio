"use client";
import { useEffect, useRef, useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { highlightKey } from "@/lib/editor-highlights";

export function FindBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const { count, active } = useEditorState({ editor, selector: ({ editor: e }) => { const s = highlightKey.getState(e.state); return { count: s?.matches.length ?? 0, active: s?.active ?? 0 }; } });

  const set = (change: { query?: string; active?: number }) => {
    editor.view.dispatch(editor.state.tr.setMeta(highlightKey, change));
    document.querySelector(".folio-find-active")?.scrollIntoView({ block: "center" });
  };
  useEffect(() => {
    input.current?.focus();
    return () => { if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(highlightKey, { query: "", active: 0 })); };
  }, [editor]);
  const step = (by: number) => { if (count) set({ active: (active + by + count) % count }); };
  const replace = (all: boolean) => {
    const matches = highlightKey.getState(editor.state)?.matches ?? [];
    // Last first, so earlier positions stay valid.
    const targets = all ? [...matches].reverse() : matches.slice(active, active + 1);
    const { tr } = editor.state;
    for (const m of targets) if (replacement) tr.insertText(replacement, m.from, m.to); else tr.delete(m.from, m.to);
    const left = matches.length - targets.length;
    editor.view.dispatch(tr.setMeta(highlightKey, { active: left ? Math.min(active, left - 1) : 0 }));
  };
  return (
    <div role="search" aria-label="Find in document" className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-raised p-2 text-sm" onKeyDown={(e) => { if (e.key === "Escape") { onClose(); editor.commands.focus(); } }}>
      <input ref={input} aria-label="Find" placeholder="Find" value={query} className="field h-9 w-40 flex-1" onChange={(e) => { setQuery(e.target.value); set({ query: e.target.value, active: 0 }); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); step(e.shiftKey ? -1 : 1); } }} />
      <span role="status" className="w-16 text-center text-muted">{query ? (count ? `${active + 1} of ${count}` : "None") : ""}</span>
      <button className="icon-btn" aria-label="Previous match" disabled={!count} onClick={() => step(-1)}><ChevronUp size={18} /></button>
      <button className="icon-btn" aria-label="Next match" disabled={!count} onClick={() => step(1)}><ChevronDown size={18} /></button>
      {editor.isEditable && <>
        <input aria-label="Replace with" placeholder="Replace with" value={replacement} className="field h-9 w-40 flex-1" onChange={(e) => setReplacement(e.target.value)} />
        <button className="btn h-9" disabled={!count} onClick={() => replace(false)}>Replace</button>
        <button className="btn h-9" disabled={!count} onClick={() => replace(true)}>Replace all</button>
      </>}
      <button className="icon-btn" aria-label="Close find" onClick={onClose}><X size={18} /></button>
    </div>
  );
}
