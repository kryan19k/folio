"use client";
import { useRef, useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { DropdownMenu, Popover } from "radix-ui";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Baseline, Bold, Check, ChevronDown, Code, Highlighter, ImageIcon, IndentDecrease, IndentIncrease, Italic, Link2,
  List, ListChecks, ListOrdered, MessageSquarePlus, Minus, PenTool, Plus, Quote, Radical, SeparatorHorizontal, Redo2, RemoveFormatting, SquareCode, Strikethrough, Subscript, NotebookPen, Superscript, Table2, Type, Underline, Undo2, type LucideIcon,
} from "lucide-react";
import { LINE_HEIGHTS, MAX_INDENT } from "@/lib/editor-schema";

const FONTS = [["Figtree", ""], ["Arial", "Arial, sans-serif"], ["Verdana", "Verdana, sans-serif"], ["Trebuchet", "Trebuchet MS, sans-serif"], ["Georgia", "Georgia, serif"], ["Times", "Times New Roman, serif"], ["Garamond", "Garamond, serif"], ["Courier", "Courier New, monospace"]];
const SIZES = [10, 11, 12, 14, 16, 18, 20, 24, 30, 36, 48, 64];
// Mid tones stay readable on both the light and the dark page.
const TEXT_COLORS = ["#dc2626", "#ea580c", "#ca8a04", "#16a34a", "#0891b2", "#3b82f6", "#7c6cf0", "#db2777", "#7a7d94"];
const MARKERS = ["#fde68a", "#bbf7d0", "#bae6fd", "#ddd6fe", "#fbcfe8", "#fed7aa", "#e2e8f0"];
const ALIGNMENTS: [string, string, LucideIcon][] = [["left", "Align left", AlignLeft], ["center", "Align center", AlignCenter], ["right", "Align right", AlignRight], ["justify", "Justify", AlignJustify]];

function changeIndent(editor: Editor, by: 1 | -1) {
  const item = editor.isActive("listItem") ? "listItem" : editor.isActive("taskItem") ? "taskItem" : null;
  if (item) return by > 0 ? editor.chain().focus().sinkListItem(item).run() : editor.chain().focus().liftListItem(item).run();
  return editor.chain().focus().command(({ tr, state }) => {
    state.doc.nodesBetween(state.selection.from, state.selection.to, (node, pos) => {
      if (!("indent" in node.attrs)) return true;
      tr.setNodeAttribute(pos, "indent", Math.max(0, Math.min(MAX_INDENT, (node.attrs.indent || 0) + by)));
      return false;
    });
    return true;
  }).run();
}

/** Leaves a line to type on when a table, rule or image lands at the very end. */
export function ensureTail(editor: Editor) {
  const { doc, schema, tr } = editor.state;
  if (!doc.lastChild?.isTextblock || doc.lastChild.type.name === "codeBlock") editor.view.dispatch(tr.insert(doc.content.size, schema.nodes.paragraph.create()));
}

function Tool({ label, icon: Icon, active, disabled, onClick }: { label: string; icon: LucideIcon; active?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={active} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      className={`icon-btn ${active ? "bg-accent-soft text-accent" : ""}`}><Icon size={18} aria-hidden /></button>
  );
}
const Rule = () => <span aria-hidden className="mx-0.5 h-6 w-px shrink-0 bg-line" />;

function Swatches({ label, icon: Icon, colors, value, onPick }: { label: string; icon: LucideIcon; colors: string[]; value?: string; onPick: (color: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const pick = (c: string | null) => { onPick(c); setOpen(false); };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger aria-label={label} title={label} className="icon-btn flex-col gap-0.5"><Icon size={16} aria-hidden /><span className="h-[3px] w-4 rounded" style={{ background: value || "currentColor" }} /></Popover.Trigger>
      <Popover.Portal><Popover.Content className="menu min-w-0 p-3" sideOffset={6} onCloseAutoFocus={(e) => e.preventDefault()}>
        <div className="grid grid-cols-5 gap-2">
          {colors.map((c) => <button key={c} aria-label={c} onClick={() => pick(c)} className="flex size-7 items-center justify-center rounded-full border border-line" style={{ background: c }}>{value === c && <Check size={14} color={colors === MARKERS ? "#15152b" : "#fff"} />}</button>)}
          <label className="relative flex size-7 cursor-pointer items-center justify-center rounded-full border border-line text-base" title="Custom colour">+<input type="color" aria-label="Custom colour" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => onPick(e.target.value)} /></label>
        </div>
        <button className="btn mt-3 h-8 w-full" onClick={() => pick(null)}>None</button>
      </Popover.Content></Popover.Portal>
    </Popover.Root>
  );
}

function LinkPopover({ editor, open, setOpen }: { editor: Editor; open: boolean; setOpen: (open: boolean) => void }) {
  const [url, setUrl] = useState("");
  const [bad, setBad] = useState(false);
  const active = useEditorState({ editor, selector: ({ editor: e }) => e.isActive("link") });
  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    let href = url.trim();
    if (/^[^\s@:/]+@[^\s@]+\.[^\s@]+$/.test(href)) href = `mailto:${href}`;
    else if (!/^(https?:\/\/|mailto:|tel:)/i.test(href)) href = `https://${href}`;
    if (!URL.canParse(href)) return setBad(true);
    if (editor.state.selection.empty && !editor.isActive("link")) editor.chain().focus().insertContent({ type: "text", text: url.trim(), marks: [{ type: "link", attrs: { href } }] }).run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setOpen(false);
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger aria-label="Link" title="Link (Ctrl+K)" className={`icon-btn ${active ? "bg-accent-soft text-accent" : ""}`}><Link2 size={18} aria-hidden /></Popover.Trigger>
      <Popover.Portal><Popover.Content className="menu w-80 p-3" sideOffset={6} onCloseAutoFocus={(e) => e.preventDefault()} onOpenAutoFocus={() => { setUrl(editor.getAttributes("link").href ?? ""); setBad(false); }}>
        <form onSubmit={apply} className="flex gap-2"><input required aria-label="Web address" placeholder="Paste or type a link" value={url} onChange={(e) => setUrl(e.target.value)} className="field" /><button className="btn-primary">Apply</button></form>
        {bad && <p role="alert" className="mt-2 text-bad">That is not a valid link.</p>}
        {active && <div className="mt-2 flex gap-2"><a className="btn h-8 flex-1" href={editor.getAttributes("link").href} target="_blank" rel="noopener noreferrer">Open</a><button className="btn h-8 flex-1" onClick={() => { editor.chain().focus().extendMarkRange("link").unsetLink().run(); setOpen(false); }}>Remove</button></div>}
      </Popover.Content></Popover.Portal>
    </Popover.Root>
  );
}

function TableMenu({ editor, inTable }: { editor: Editor; inTable: boolean }) {
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState([3, 3]);
  const run = (f: () => void) => { f(); setOpen(false); };
  const c = () => editor.chain().focus();
  const actions: [string, () => void][] = [
    ["Insert row above", () => c().addRowBefore().run()], ["Insert row below", () => c().addRowAfter().run()], ["Insert column left", () => c().addColumnBefore().run()], ["Insert column right", () => c().addColumnAfter().run()],
    ["Merge or split cells", () => c().mergeOrSplit().run()], ["Toggle header row", () => c().toggleHeaderRow().run()], ["Delete row", () => c().deleteRow().run()], ["Delete column", () => c().deleteColumn().run()], ["Delete table", () => c().deleteTable().run()],
  ];
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger aria-label="Table" title="Table" className={`icon-btn ${inTable ? "bg-accent-soft text-accent" : ""}`}><Table2 size={18} aria-hidden /></Popover.Trigger>
      <Popover.Portal><Popover.Content className="menu" sideOffset={6} onCloseAutoFocus={(e) => e.preventDefault()}>
        {inTable ? actions.map(([label, f]) => <button key={label} className="menu-item hover:bg-accent-soft" onClick={() => run(f)}>{label}</button>) : (
          <div className="p-2"><p className="mb-2 font-medium">{size[1]} columns × {size[0]} rows</p>
            <div className="grid w-fit grid-cols-8 gap-1">{Array.from({ length: 48 }, (_, i) => { const r = Math.floor(i / 8) + 1, col = i % 8 + 1; return (
              <button key={i} aria-label={`${col} columns by ${r} rows`} onMouseEnter={() => setSize([r, col])} onFocus={() => setSize([r, col])} className={`size-5 rounded border ${r <= size[0] && col <= size[1] ? "border-accent bg-accent-soft" : "border-line"}`}
                onClick={() => run(() => { c().insertTable({ rows: r, cols: col, withHeaderRow: r > 1 }).run(); ensureTail(editor); })} />
            ); })}</div></div>
        )}
      </Popover.Content></Popover.Portal>
    </Popover.Root>
  );
}

export function Toolbar({ editor, onImage, onComment, onInsert, linkOpen, setLinkOpen }: { editor: Editor; onInsert: (what: "footnote" | "equation" | "drawing") => void; onImage: (file: File) => void; onComment: () => void; linkOpen: boolean; setLinkOpen: (open: boolean) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const block = e.isActive("heading") ? e.getAttributes("heading") : e.getAttributes("paragraph");
      const style = e.getAttributes("textStyle");
      return {
        bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), strike: e.isActive("strike"), code: e.isActive("code"), sub: e.isActive("subscript"), sup: e.isActive("superscript"),
        bullet: e.isActive("bulletList"), ordered: e.isActive("orderedList"), task: e.isActive("taskList"), quote: e.isActive("blockquote"), codeBlock: e.isActive("codeBlock"), table: e.isActive("table"),
        level: ([1, 2, 3] as const).find((level) => e.isActive("heading", { level })) ?? 0,
        align: (block.textAlign as string) ?? "left", lineHeight: (block.lineHeight as string) ?? "", color: style.color as string | undefined,
        font: (style.fontFamily as string | undefined) ?? "", size: parseInt(style.fontSize ?? "") || 0, marker: e.getAttributes("highlight").color as string | undefined,
        undo: e.can().undo(), redo: e.can().redo(),
      };
    },
  });
  const run = () => editor.chain().focus();
  const defaultSize = [16, 38, 23, 18][s.level];
  const AlignIcon = ALIGNMENTS.find(([v]) => v === s.align)?.[2] ?? AlignLeft;
  const knownFont = FONTS.some(([, v]) => v === s.font);
  const select = "h-9 shrink-0 rounded-lg bg-transparent px-1 text-sm font-medium hover:bg-hover";
  const keepFocus = (e: Event) => { e.preventDefault(); editor.commands.focus(); };
  const more: [string, LucideIcon, boolean, () => void][] = [
    ["Strikethrough", Strikethrough, s.strike, () => run().toggleStrike().run()], ["Quote", Quote, s.quote, () => run().toggleBlockquote().run()], ["Code block", SquareCode, s.codeBlock, () => run().toggleCodeBlock().run()], ["Inline code", Code, s.code, () => run().toggleCode().run()],
    ["Superscript", Superscript, s.sup, () => run().unsetSubscript().toggleSuperscript().run()], ["Subscript", Subscript, s.sub, () => run().unsetSuperscript().toggleSubscript().run()],
    ["Clear formatting", RemoveFormatting, false, () => run().unsetAllMarks().clearNodes().run()],
  ];
  const inserts: [string, LucideIcon, () => void][] = [
    ["Comment", MessageSquarePlus, onComment], ["Equation", Radical, () => onInsert("equation")], ["Drawing", PenTool, () => onInsert("drawing")], ["Footnote", NotebookPen, () => onInsert("footnote")],
    ["Page break", SeparatorHorizontal, () => { run().insertContentAt(editor.state.selection.to, { type: "pageBreak" }).run(); ensureTail(editor); }], ["Horizontal line", Minus, () => { run().setHorizontalRule().run(); ensureTail(editor); }],
  ];
  return (
    <div role="group" aria-label="Formatting" className="flex items-center gap-0.5 rounded-xl border border-line bg-raised px-2 py-1 max-md:overflow-x-auto max-md:[scrollbar-width:none] md:flex-wrap">
      <Tool label="Undo" icon={Undo2} disabled={!s.undo} onClick={() => run().undo().run()} />
      <Tool label="Redo" icon={Redo2} disabled={!s.redo} onClick={() => run().redo().run()} />
      <Rule />
      <select aria-label="Text style" value={s.level} className={select} onChange={(e) => { const level = Number(e.target.value); if (level) run().setHeading({ level: level as 1 | 2 | 3 }).run(); else run().setParagraph().run(); }}>
        <option value={0}>Normal text</option><option value={1}>Heading 1</option><option value={2}>Heading 2</option><option value={3}>Heading 3</option>
      </select>
      <select aria-label="Font" value={knownFont ? s.font : "other"} className={`${select} w-19`} onChange={(e) => e.target.value ? run().setFontFamily(e.target.value).run() : run().unsetFontFamily().run()}>
        {FONTS.map(([name, v]) => <option key={name} value={v} style={{ fontFamily: v || undefined }}>{name}</option>)}
        {!knownFont && <option value="other" disabled>{s.font.split(",")[0].replace(/["']/g, "")}</option>}
      </select>
      <select aria-label="Font size" value={s.size || defaultSize} className={select} onChange={(e) => run().setFontSize(`${e.target.value}px`).run()}>
        {[...new Set([...SIZES, s.size || defaultSize])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      <Rule />
      <Tool label="Bold (Ctrl+B)" icon={Bold} active={s.bold} onClick={() => run().toggleBold().run()} />
      <Tool label="Italic (Ctrl+I)" icon={Italic} active={s.italic} onClick={() => run().toggleItalic().run()} />
      <Tool label="Underline (Ctrl+U)" icon={Underline} active={s.underline} onClick={() => run().toggleUnderline().run()} />
      <Swatches label="Text colour" icon={Baseline} colors={TEXT_COLORS} value={s.color} onPick={(c) => c ? run().setColor(c).run() : run().unsetColor().run()} />
      <Swatches label="Highlight colour" icon={Highlighter} colors={MARKERS} value={s.marker} onPick={(c) => c ? run().setHighlight({ color: c }).run() : run().unsetHighlight().run()} />
      <Rule />
      <Tool label="Bulleted list" icon={List} active={s.bullet} onClick={() => run().toggleBulletList().run()} />
      <Tool label="Numbered list" icon={ListOrdered} active={s.ordered} onClick={() => run().toggleOrderedList().run()} />
      <Tool label="Checklist" icon={ListChecks} active={s.task} onClick={() => run().toggleTaskList().run()} />
      <DropdownMenu.Root>
        <DropdownMenu.Trigger aria-label="Alignment and spacing" title="Alignment and spacing" className="icon-btn w-11 gap-0.5"><AlignIcon size={18} aria-hidden /><ChevronDown size={12} aria-hidden /></DropdownMenu.Trigger>
        <DropdownMenu.Portal><DropdownMenu.Content className="menu" sideOffset={6} onCloseAutoFocus={keepFocus}>
          {ALIGNMENTS.map(([v, label, Icon]) => <DropdownMenu.Item key={v} className="menu-item" onSelect={() => run().setTextAlign(v).run()}><Icon size={16} />{label}{s.align === v && <Check size={15} className="ml-auto text-accent" />}</DropdownMenu.Item>)}
          <DropdownMenu.Item className="menu-item" onSelect={() => changeIndent(editor, 1)}><IndentIncrease size={16} />Increase indent</DropdownMenu.Item>
          <DropdownMenu.Item className="menu-item" onSelect={() => changeIndent(editor, -1)}><IndentDecrease size={16} />Decrease indent</DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Label className="px-2.5 py-1 text-muted">Line spacing</DropdownMenu.Label>
          {["", ...LINE_HEIGHTS].map((v) => <DropdownMenu.Item key={v} className="menu-item" onSelect={() => run().updateAttributes("paragraph", { lineHeight: v || null }).updateAttributes("heading", { lineHeight: v || null }).run()}>{({ "": "Default", "1": "Single", "2": "Double" } as Record<string, string>)[v] ?? v}{s.lineHeight === v && <Check size={15} className="ml-auto text-accent" />}</DropdownMenu.Item>)}
        </DropdownMenu.Content></DropdownMenu.Portal>
      </DropdownMenu.Root>
      <Rule />
      <LinkPopover editor={editor} open={linkOpen} setOpen={setLinkOpen} />
      <Tool label="Image" icon={ImageIcon} onClick={() => file.current?.click()} />
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden aria-label="Choose image" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onImage(f); }} />
      <TableMenu editor={editor} inTable={s.table} />
      <DropdownMenu.Root>
        <DropdownMenu.Trigger aria-label="Insert" title="Insert" className="icon-btn w-11 gap-0.5"><Plus size={18} aria-hidden /><ChevronDown size={12} aria-hidden /></DropdownMenu.Trigger>
        <DropdownMenu.Portal><DropdownMenu.Content className="menu" align="end" sideOffset={6} onCloseAutoFocus={(e) => e.preventDefault()}>
          {inserts.map(([label, Icon, action]) => <DropdownMenu.Item key={label} className="menu-item" onSelect={action}><Icon size={16} />{label}</DropdownMenu.Item>)}
        </DropdownMenu.Content></DropdownMenu.Portal>
      </DropdownMenu.Root>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger aria-label="More formatting" title="More formatting" className="icon-btn w-11 gap-0.5"><Type size={17} aria-hidden /><ChevronDown size={12} aria-hidden /></DropdownMenu.Trigger>
        <DropdownMenu.Portal><DropdownMenu.Content className="menu" align="end" sideOffset={6} onCloseAutoFocus={keepFocus}>
          {more.map(([label, Icon, on, action]) => <DropdownMenu.Item key={label} className="menu-item" onSelect={action}><Icon size={16} />{label}{on && <Check size={15} className="ml-auto text-accent" />}</DropdownMenu.Item>)}
        </DropdownMenu.Content></DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
