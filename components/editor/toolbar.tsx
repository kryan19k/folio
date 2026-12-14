"use client";
import { useEditorState, type Editor } from "@tiptap/react";
import { Bold, Italic, List, ListOrdered, Redo2, Underline, Undo2, type LucideIcon } from "lucide-react";

export function Toolbar({ editor }: { editor: Editor }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"),
      bullet: e.isActive("bulletList"), ordered: e.isActive("orderedList"),
      level: ([1, 2, 3] as const).find((level) => e.isActive("heading", { level })) ?? 0,
      undo: e.can().undo(), redo: e.can().redo(),
    }),
  });
  const run = () => editor.chain().focus();
  const button = (label: string, Icon: LucideIcon, action: () => void, options: { active?: boolean; disabled?: boolean }) => (
    <button type="button" aria-label={label} title={label} aria-pressed={options.active} disabled={options.disabled}
      onMouseDown={(e) => e.preventDefault()} onClick={action}
      className={`shrink-0 rounded-md p-2 disabled:opacity-35 ${options.active ? "bg-accent-soft text-accent" : "hover:bg-canvas"}`}>
      <Icon size={18} aria-hidden />
    </button>
  );
  const rule = <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-line" />;
  return (
    <div role="group" aria-label="Formatting" className="flex items-center gap-0.5 overflow-x-auto border-t border-line px-2 py-1 sm:px-4">
      {button("Undo", Undo2, () => run().undo().run(), { disabled: !s.undo })}
      {button("Redo", Redo2, () => run().redo().run(), { disabled: !s.redo })}
      {rule}
      <select aria-label="Text style" value={s.level} className="h-9 shrink-0 rounded-md bg-white px-2 text-sm hover:bg-canvas"
        onChange={(e) => {
          const level = Number(e.target.value);
          if (level) run().setHeading({ level: level as 1 | 2 | 3 }).run(); else run().setParagraph().run();
        }}>
        <option value={0}>Paragraph</option><option value={1}>Heading 1</option><option value={2}>Heading 2</option><option value={3}>Heading 3</option>
      </select>
      {rule}
      {button("Bold", Bold, () => run().toggleBold().run(), { active: s.bold })}
      {button("Italic", Italic, () => run().toggleItalic().run(), { active: s.italic })}
      {button("Underline", Underline, () => run().toggleUnderline().run(), { active: s.underline })}
      {rule}
      {button("Bulleted list", List, () => run().toggleBulletList().run(), { active: s.bullet })}
      {button("Numbered list", ListOrdered, () => run().toggleOrderedList().run(), { active: s.ordered })}
    </div>
  );
}
