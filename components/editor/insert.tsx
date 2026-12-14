"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import katex from "katex";
import { Circle, Minus, MoveUpRight, Pencil, Square, Type, Undo2, type LucideIcon } from "lucide-react";
import { DRAWING_HEIGHT, DRAWING_WIDTH, MAX_DRAWING_CHARS, drawingUrl, parseDrawing, shapeSvg, type Shape } from "@/lib/drawing";
import { KATEX } from "@/lib/editor-schema";
import { DEFAULT_PAGE } from "@/lib/pagination";
import type { PageSetup } from "@/lib/types";
import { Dialog } from "@/components/ui";

/** An equation or drawing being edited. No position means a new one. */
export type Target = { pos: number; type: string; value: string } | null;

/** Finds the object again, since other people may have moved it while the dialog was open. */
function locate(editor: Editor, target: NonNullable<Target>, attr: string) {
  const same = (pos: number) => { const n = pos <= editor.state.doc.content.size ? editor.state.doc.nodeAt(pos) : null; return n?.type.name === target.type && n.attrs[attr] === target.value; };
  if (same(target.pos)) return target.pos;
  let found = -1;
  editor.state.doc.descendants((_n, pos) => { if (found < 0 && same(pos)) found = pos; });
  return found;
}
/** Inserts or replaces, and says whether it worked. */
function place(editor: Editor, target: Target, type: string, attr: string, value: string) {
  if (!target) { editor.chain().focus().insertContentAt(editor.state.selection.to, { type, attrs: { [attr]: value } }).run(); return true; } // after the selection, never over it
  const pos = locate(editor, target, attr);
  if (pos < 0) return false;
  const { tr, schema } = editor.state;
  if (!value) tr.delete(pos, pos + 1);
  else if (type === target.type) tr.setNodeAttribute(pos, attr, value);
  else { editor.chain().focus().insertContentAt({ from: pos, to: pos + 1 }, { type: schema.nodes[type].name, attrs: { [attr]: value } }).run(); return true; }
  editor.view.dispatch(tr);
  return true;
}

const GONE = "Someone removed this while you were editing it.";
const SYMBOLS: [string, string][] = [
  ["a/b", "\\frac{a}{b}"], ["√", "\\sqrt{x}"], ["x²", "x^{2}"], ["xᵢ", "x_{i}"], ["∑", "\\sum_{i=1}^{n}"], ["∫", "\\int_{a}^{b}"], ["∏", "\\prod_{i=1}^{n}"], ["lim", "\\lim_{x \\to 0}"],
  ["π", "\\pi"], ["θ", "\\theta"], ["α", "\\alpha"], ["β", "\\beta"], ["Δ", "\\Delta"], ["∞", "\\infty"], ["≤", "\\le"], ["≥", "\\ge"], ["≠", "\\ne"], ["≈", "\\approx"], ["±", "\\pm"], ["×", "\\times"], ["→", "\\to"], ["∈", "\\in"],
  ["matrix", "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}"], ["cases", "\\begin{cases} a & x > 0 \\\\ b & x \\le 0 \\end{cases}"],
];

/** Mounts inside the dialog's portal, so the element exists when the effect runs. */
function Formula({ latex, block }: { latex: string; block: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { katex.render(latex || "\\text{Your equation appears here}", ref.current!, { ...KATEX, displayMode: block }); }, [latex, block]);
  return <div ref={ref} className="mt-3 flex min-h-20 items-center justify-center overflow-x-auto rounded-xl border border-line bg-paper p-4 text-lg" aria-label="Preview" />;
}

export function EquationDialog({ editor, target, onClose, onError }: { editor: Editor; target: Target; onClose: () => void; onError: (message: string) => void }) {
  const [latex, setLatex] = useState(target?.value ?? "");
  const [block, setBlock] = useState(target?.type === "blockMath");
  const input = useRef<HTMLTextAreaElement>(null);
  const insert = (snippet: string) => {
    const el = input.current!;
    el.focus();
    el.setRangeText(snippet, el.selectionStart, el.selectionEnd, "end");
    setLatex(el.value);
  };
  const save = (value: string) => {
    if (!place(editor, target, block ? "blockMath" : "inlineMath", "latex", value)) onError(GONE);
    onClose();
  };
  return (
    <Dialog wide title={target ? "Edit equation" : "Insert equation"} description="Written in LaTeX. Pick a symbol or type your own." onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (latex.trim()) save(latex.trim()); }}>
        <div className="mt-4 flex flex-wrap gap-1">{SYMBOLS.map(([label, snippet]) => <button key={label} type="button" title={snippet} className="btn h-8 min-w-9 px-2" onClick={() => insert(snippet)}>{label}</button>)}</div>
        <textarea ref={input} autoFocus aria-label="LaTeX" rows={3} maxLength={5000} spellCheck={false} value={latex} onChange={(e) => setLatex(e.target.value)} className="field mt-3 h-auto py-2 font-mono" placeholder="E = mc^2" />
        <Formula latex={latex} block={block} />
        <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} />Show on its own line</label>
        <div className="mt-4 flex gap-2"><button className="btn-primary" disabled={!latex.trim()}>{target ? "Save" : "Insert"}</button>{target && <button type="button" className="btn text-bad" onClick={() => save("")}>Remove</button>}</div>
      </form>
    </Dialog>
  );
}

type Tool = Shape["type"];
const TOOLS: [Tool, string, LucideIcon][] = [["pen", "Pen", Pencil], ["line", "Line", Minus], ["arrow", "Arrow", MoveUpRight], ["rect", "Rectangle", Square], ["ellipse", "Ellipse", Circle], ["text", "Text", Type]];
const COLORS = ["#15152b", "#dc2626", "#ea580c", "#16a34a", "#2563eb", "#7c3aed"];

export function DrawingDialog({ editor, target, onClose, onError }: { editor: Editor; target: Target; onClose: () => void; onError: (message: string) => void }) {
  const [shapes, setShapes] = useState<Shape[]>(() => parseDrawing(target?.value) ?? []);
  const [current, setCurrent] = useState<Shape | null>(null);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(COLORS[0]);
  const [width, setWidth] = useState(3);
  const [text, setText] = useState("");
  const data = useMemo(() => JSON.stringify(shapes), [shapes]);
  const base = useMemo(() => drawingUrl(data), [data]);
  const point = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - box.left) / box.width * DRAWING_WIDTH, (e.clientY - box.top) / box.height * DRAWING_HEIGHT].map((n) => Math.round(n * 10) / 10);
  };
  const down = (e: React.PointerEvent) => {
    if (e.button) return;
    const [x, y] = point(e);
    if (tool === "text") { if (text.trim()) setShapes([...shapes, { type: "text", x1: x, y1: y, text: text.trim(), color, width }]); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    setCurrent(tool === "pen" ? { type: "pen", points: [x, y], color, width } : { type: tool, x1: x, y1: y, x2: x, y2: y, color, width });
  };
  const move = (e: React.PointerEvent) => {
    if (!current || current.type === "text") return;
    const [x, y] = point(e);
    setCurrent(current.type === "pen" ? { ...current, points: [...current.points, x, y] } : { ...current, x2: x, y2: y });
  };
  const up = () => { if (current) { setShapes([...shapes, current]); setCurrent(null); } };
  const tooBig = data.length > MAX_DRAWING_CHARS || shapes.length > 2000;
  const save = () => { if (!place(editor, target, "drawing", "shapes", data)) onError(GONE); onClose(); };
  const overlay = current && `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DRAWING_WIDTH} ${DRAWING_HEIGHT}">${shapeSvg(current)}</svg>`)}`;
  return (
    <Dialog wide title={target ? "Edit drawing" : "Insert drawing"} onClose={onClose}>
      <div className="mt-4 flex flex-wrap items-center gap-1" role="group" aria-label="Drawing tools">
        {TOOLS.map(([value, label, Icon]) => <button key={value} aria-label={label} title={label} aria-pressed={tool === value} onClick={() => setTool(value)} className={`icon-btn ${tool === value ? "bg-accent-soft text-accent" : ""}`}><Icon size={18} aria-hidden /></button>)}
        <span className="mx-1 h-6 w-px bg-line" />
        {COLORS.map((c) => <button key={c} aria-label={`Colour ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} className={`size-7 rounded-full border border-line ${color === c ? "ring-2 ring-accent ring-offset-2 ring-offset-raised" : ""}`} style={{ background: c }} />)}
        <select aria-label="Thickness" value={width} onChange={(e) => setWidth(Number(e.target.value))} className="field ml-2 h-9 w-24">{[[1, "Thin"], [3, "Medium"], [6, "Thick"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <button className="icon-btn ml-auto" aria-label="Undo" disabled={!shapes.length} onClick={() => setShapes(shapes.slice(0, -1))}><Undo2 size={18} /></button>
        <button className="btn h-9" disabled={!shapes.length} onClick={() => setShapes([])}>Clear</button>
      </div>
      {tool === "text" && <input autoFocus aria-label="Text to place" placeholder="Type here, then click the drawing to place it" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} className="field mt-3" />}
      <div className="relative mt-3 cursor-crosshair touch-none overflow-hidden rounded-xl border border-line select-none" aria-label="Drawing area" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={base} alt="" draggable={false} className="block w-full" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {overlay && <img src={overlay} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full" />}
      </div>
      {tooBig && <p role="alert" className="mt-2 text-sm text-bad">This drawing is too detailed to save. Undo some strokes.</p>}
      <button className="btn-primary mt-4" disabled={!shapes.length || tooBig} onClick={save}>{target ? "Save" : "Insert"}</button>
    </Dialog>
  );
}

/** The notes themselves. Numbers in the text come from CSS counters and always match this order. */
export function Footnotes({ editor, readOnly }: { editor: Editor; readOnly: boolean }) {
  const notes = useEditorState({ editor, selector: ({ editor: e }) => {
    const found: { pos: number; note: string }[] = [];
    e.state.doc.descendants((n, pos) => { if (n.type.name === "footnote") found.push({ pos, note: n.attrs.note }); });
    return found;
  } });
  if (!notes.length) return null;
  return (
    <section aria-label="Footnotes" className="pt-6">
      <ol className="space-y-1 border-t border-line pt-3 text-sm">
        {notes.map(({ pos, note }, i) => (
          <li key={i} className="flex gap-2"><span className="w-5 shrink-0 text-right text-accent">{i + 1}</span>
            {readOnly ? <span className="min-w-0 flex-1 whitespace-pre-wrap">{note}</span>
              : <textarea id={`footnote-${i}`} rows={1} maxLength={2000} aria-label={`Footnote ${i + 1}`} placeholder="Write the note" value={note} className="field-sizing-content min-w-0 flex-1 resize-none rounded bg-transparent px-1 outline-offset-0 placeholder:text-muted hover:bg-hover"
                onChange={(e) => editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, "note", e.target.value.toWellFormed()))} />}
          </li>
        ))}
      </ol>
    </section>
  );
}
export function focusFootnote(editor: Editor, pos: number) {
  let index = 0;
  editor.state.doc.nodesBetween(0, pos, (n, at) => { if (n.type.name === "footnote" && at < pos) index++; });
  setTimeout(() => { const el = document.getElementById(`footnote-${index}`); el?.focus(); el?.scrollIntoView({ block: "center" }); }, 50);
}

export function PageSetupDialog({ page, onSave, onClose }: { page: PageSetup | null; onSave: (page: PageSetup | null) => Promise<void>; onClose: () => void }) {
  const [paged, setPaged] = useState(!!page);
  const [p, setP] = useState(page ?? DEFAULT_PAGE);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); try { await onSave(paged ? p : null); } finally { setBusy(false); } };
  return (
    <Dialog title="Page setup" description="Applies to everyone who opens this document." onClose={onClose}>
      <form onSubmit={submit} className="mt-4 space-y-4 text-sm">
        <div className="grid grid-cols-2 gap-2">{[[true, "Pages", "Sheets with margins, header and footer"], [false, "Pageless", "One continuous page"]].map(([value, label, hint]) => (
          <button key={String(value)} type="button" aria-pressed={paged === value} onClick={() => setPaged(value as boolean)} className={`rounded-xl border p-3 text-left ${paged === value ? "border-accent bg-accent-soft" : "border-line"}`}><b className="block">{label}</b><span className="text-muted">{hint}</span></button>
        ))}</div>
        {paged && <>
          <div className="grid grid-cols-2 gap-3">
            <label>Paper<select className="field mt-1" value={p.size} onChange={(e) => setP({ ...p, size: e.target.value as PageSetup["size"] })}><option value="letter">Letter (8.5 × 11 in)</option><option value="a4">A4 (21 × 29.7 cm)</option><option value="legal">Legal (8.5 × 14 in)</option></select></label>
            <label>Orientation<select className="field mt-1" value={String(p.landscape)} onChange={(e) => setP({ ...p, landscape: e.target.value === "true" })}><option value="false">Portrait</option><option value="true">Landscape</option></select></label>
          </div>
          <fieldset><legend>Margins in inches</legend><div className="mt-1 grid grid-cols-4 gap-2">{(["top", "right", "bottom", "left"] as const).map((side) => (
            <label key={side} className="text-muted capitalize">{side}<input type="number" required min={0} max={3} step={0.05} className="field mt-1" value={Number.isNaN(p.margins[side]) ? "" : p.margins[side]} onChange={(e) => setP({ ...p, margins: { ...p.margins, [side]: e.target.valueAsNumber } })} /></label>
          ))}</div></fieldset>
          <label className="block">Header<input className="field mt-1" maxLength={200} value={p.header} onChange={(e) => setP({ ...p, header: e.target.value })} /></label>
          <label className="block">Footer<input className="field mt-1" maxLength={200} value={p.footer} onChange={(e) => setP({ ...p, footer: e.target.value })} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={p.numbers} onChange={(e) => setP({ ...p, numbers: e.target.checked })} />Show page numbers</label>
        </>}
        <button className="btn-primary" disabled={busy}>Apply</button>
      </form>
    </Dialog>
  );
}
