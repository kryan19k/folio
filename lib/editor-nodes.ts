import { Mark, Node } from "@tiptap/core";
import { drawingUrl, parseDrawing } from "./drawing";

const data = (name: string, fallback: string | null = null) => ({
  default: fallback,
  parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`) ?? fallback,
  renderHTML: (a: Record<string, unknown>) => a[name] == null ? {} : { [`data-${name}`]: a[name] },
});

/** The number comes from CSS counters, so notes renumber themselves. The text is edited below the document. */
export const Footnote = Node.create({
  name: "footnote", group: "inline", inline: true, atom: true,
  addAttributes: () => ({ note: data("note", "") }),
  parseHTML: () => [{ tag: "sup[data-footnote]", priority: 60 }],
  renderHTML: ({ HTMLAttributes, node }) => ["sup", { ...HTMLAttributes, "data-footnote": "", title: node.attrs.note || "Empty footnote" }],
});

export const PageBreak = Node.create({
  name: "pageBreak", group: "block", atom: true, selectable: true,
  parseHTML: () => [{ tag: "div[data-page-break]" }],
  renderHTML: () => ["div", { "data-page-break": "" }],
});

export const Drawing = Node.create({
  name: "drawing", group: "block", atom: true, draggable: true,
  addAttributes: () => ({ shapes: data("shapes", "[]") }),
  parseHTML: () => [{ tag: "img[data-shapes]", priority: 60, getAttrs: (el) => parseDrawing((el as HTMLElement).dataset.shapes) ? null : false }],
  renderHTML: ({ HTMLAttributes, node }) => ["img", { ...HTMLAttributes, src: drawingUrl(node.attrs.shapes), alt: "Drawing" }],
});

const suggestion = (name: string, tag: string) => Mark.create({
  name, inclusive: false,
  addAttributes: () => ({ id: data("id"), author: data("author"), name: data("name"), at: data("at") }),
  // Outranks strikethrough, which also claims <del>.
  parseHTML: () => [{ tag: `${tag}[data-author]`, priority: 70 }],
  renderHTML: ({ HTMLAttributes }) => [tag, { ...HTMLAttributes, title: `Suggested by ${HTMLAttributes["data-name"]}` }, 0],
});
export const Insertion = suggestion("insertion", "ins");
export const Deletion = suggestion("deletion", "del");
