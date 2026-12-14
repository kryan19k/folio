import { Extension, getSchema, type JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Color, FontFamily, FontSize, TextStyle } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { Code } from "@tiptap/extension-code";
import { CodeBlock } from "@tiptap/extension-code-block";
import { BlockMath, InlineMath } from "@tiptap/extension-mathematics";
import { parseDrawing } from "./drawing";
import { Deletion, Drawing, Footnote, Insertion, PageBreak } from "./editor-nodes";

export const LINE_HEIGHTS = ["1", "1.15", "1.5", "2"];
export const MAX_INDENT = 8;

/** Line spacing and indentation, stored as plain attributes on text blocks. */
const BlockFormat = Extension.create({
  name: "blockFormat",
  addGlobalAttributes() {
    return [{
      types: ["paragraph", "heading"],
      attributes: {
        lineHeight: {
          default: null,
          parseHTML: (el) => LINE_HEIGHTS.includes(el.style.lineHeight) ? el.style.lineHeight : null,
          renderHTML: (a) => a.lineHeight ? { style: `line-height: ${a.lineHeight}` } : {},
        },
        indent: {
          default: 0,
          parseHTML: (el) => Math.min(MAX_INDENT, Number(el.dataset.indent) || 0),
          renderHTML: (a) => a.indent ? { "data-indent": a.indent, style: `margin-left: ${a.indent * 2}rem` } : {},
        },
      },
    }];
  },
});

const isWebUrl = (v: unknown) => typeof v === "string" && v.length <= 2000 && /^(https?:\/\/|mailto:|tel:)/i.test(v);
const IMAGE_PATH = /^\/api\/documents\/[0-9a-f-]{36}\/images\/[0-9a-f-]{36}$/;

// Formulas come from other people: no links, no HTML, and bounded size.
export const KATEX = { throwOnError: false, trust: false, maxSize: 20, maxExpand: 200 };

// One extension list drives both the browser editor and server validation.
export const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    trailingNode: false,
    undoRedo: false, // live editing brings its own, limited to your own changes
    code: false, codeBlock: false,
    link: { openOnClick: false, defaultProtocol: "https", isAllowedUri: (url) => isWebUrl(url) || /^[\w-]+(\.[\w-]+)+/.test(url) },
  }),
  // By default code refuses all other marks; suggestions have to fit inside it.
  Code.extend({ excludes: "code" }), CodeBlock.extend({ marks: "insertion deletion" }),
  Insertion, Deletion, Footnote, PageBreak, Drawing,
  InlineMath.configure({ katexOptions: KATEX }), BlockMath.configure({ katexOptions: KATEX }),
  TextStyle, Color, FontFamily, FontSize, Subscript, Superscript, BlockFormat,
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  TaskList, TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: true } }),
  Image.configure({ resize: { enabled: true, alwaysPreserveAspectRatio: true, minWidth: 60, minHeight: 30 } }),
];
export const schema = getSchema(extensions);

export const EMPTY_DOC: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };
export const MAX_CONTENT_BYTES = 2 * 1024 * 1024;
const MAX_DEPTH = 32;
const MAX_NODES = 30_000;

type Check = (value: unknown) => boolean;
const oneOf = (...values: unknown[]): Check => (v) => values.includes(v);
const matches = (pattern: RegExp): Check => (v) => typeof v === "string" && pattern.test(v);
const integer = (min: number, max: number): Check => (v) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const color = matches(/^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]{3,40}\)|[a-z]{3,24})$/i);
const size: Check = (v) => typeof v === "number" && v > 0 && v <= 10_000;
const text = (max: number): Check => (v) => typeof v === "string" && v.length <= max && isStorableText(v);

const BLOCK = { textAlign: oneOf("left", "center", "right", "justify"), lineHeight: oneOf(...LINE_HEIGHTS), indent: integer(0, MAX_INDENT) };
const CELL = {
  colspan: integer(1, 100), rowspan: integer(1, 1000), align: oneOf("left", "center", "right"),
  colwidth: (v: unknown) => Array.isArray(v) && v.length <= 100 && v.every((w) => integer(0, 5000)(w)),
};
const NODES: Record<string, Record<string, Check>> = {
  doc: {}, text: {}, hardBreak: {}, horizontalRule: {}, pageBreak: {}, blockquote: {}, bulletList: {}, listItem: {}, taskList: {}, table: {}, tableRow: {},
  paragraph: BLOCK,
  footnote: { note: text(2000) },
  inlineMath: { latex: text(5000) }, blockMath: { latex: text(5000) },
  drawing: { shapes: (v) => parseDrawing(v) !== null },
  heading: { ...BLOCK, level: oneOf(1, 2, 3) },
  codeBlock: { language: matches(/^[\w+#.-]{1,30}$/) },
  orderedList: { start: integer(0, 1_000_000), type: oneOf("1", "a", "A", "i", "I") },
  taskItem: { checked: (v) => typeof v === "boolean" },
  tableCell: CELL, tableHeader: CELL,
  image: { src: (v) => typeof v === "string" && v.length <= 2000 && (/^https:\/\//i.test(v) || IMAGE_PATH.test(v)), alt: text(500), title: text(500), width: size, height: size },
};
const SUGGESTION = { id: matches(/^[\w-]{1,40}$/), author: matches(/^[0-9a-f-]{36}$/), name: text(120), at: matches(/^[\d:.TZ-]{10,30}$/) };
const MARKS: Record<string, Record<string, Check>> = {
  insertion: SUGGESTION, deletion: SUGGESTION,
  bold: {}, italic: {}, underline: {}, strike: {}, code: {}, subscript: {}, superscript: {},
  highlight: { color },
  textStyle: { color, fontFamily: matches(/^[\w\s"',-]{1,200}$/), fontSize: matches(/^\d{1,3}(\.\d{1,4})?(px|pt|em|rem|%)$/) },
  link: { href: isWebUrl, target: oneOf("_blank", "_self"), rel: matches(/^[a-z ]{0,60}$/), title: text(500) },
};
const REQUIRED: Record<string, string> = { heading: "level", image: "src", link: "href" };
const NODE_KEYS = new Set(["type", "attrs", "content", "marks", "text"]);

export class ContentError extends Error {}
const fail = (message: string): never => { throw new ContentError(message); };
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// Postgres jsonb cannot store NUL or unpaired surrogates.
export function isStorableText(s: string) {
  return !s.includes("\0") && !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);
}

function checkAttrs(type: string, attrs: unknown, rules: Record<string, Check>) {
  if (attrs !== undefined && !isObject(attrs)) return fail("Invalid attributes.");
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value !== null && !(Object.hasOwn(rules, key) && rules[key](value))) fail(`Unsupported attribute "${key}" on ${type}.`);
  }
  const required = REQUIRED[type];
  if (required && (attrs as Record<string, unknown> | undefined)?.[required] == null) fail(`Missing "${required}" on ${type}.`);
}

/** Throws ContentError unless the value is a document this editor can produce. */
export function validateContent(input: unknown): JSONContent {
  // Cheap iterative bounds first, so the recursive schema check is always safe.
  const stack: { node: unknown; depth: number }[] = [{ node: input, depth: 1 }];
  let count = 0;
  while (stack.length) {
    const { node, depth } = stack.pop()!;
    if (++count > MAX_NODES) fail("This document has too many lines or blocks.");
    if (depth > MAX_DEPTH) fail("This document is nested too deeply.");
    if (!isObject(node) || typeof node.type !== "string" || !Object.hasOwn(NODES, node.type)) return fail("Unsupported content type.");
    for (const key of Object.keys(node)) if (!NODE_KEYS.has(key)) fail(`Unexpected field "${key}".`);
    checkAttrs(node.type, node.attrs, NODES[node.type]);
    if (node.type === "text") {
      if (typeof node.text !== "string" || !node.text || !isStorableText(node.text)) fail("Invalid text.");
    } else if (node.text !== undefined) fail("Unexpected text.");
    if (node.marks !== undefined) {
      if (!Array.isArray(node.marks) || node.marks.length > 12) return fail("Invalid formatting.");
      for (const mark of node.marks) {
        if (!isObject(mark) || typeof mark.type !== "string" || !Object.hasOwn(MARKS, mark.type)) return fail("Unsupported formatting.");
        if (Object.keys(mark).some((k) => k !== "type" && k !== "attrs")) fail("Unsupported formatting.");
        checkAttrs(mark.type, mark.attrs, MARKS[mark.type]);
      }
    }
    if (node.content !== undefined) {
      if (!Array.isArray(node.content)) return fail("Invalid content.");
      if (count + node.content.length > MAX_NODES) fail("This document has too many lines or blocks.");
      for (const child of node.content) stack.push({ node: child, depth: depth + 1 });
    }
  }
  if ((input as JSONContent).type !== "doc") fail("Content must be a document.");
  if (new TextEncoder().encode(JSON.stringify(input)).length > MAX_CONTENT_BYTES) fail("This document is larger than 2 MiB.");
  try { schema.nodeFromJSON(input).check(); }
  catch { fail("The document structure is invalid."); }
  return input as JSONContent;
}

/**
 * Pasted pages carry styles and images the server refuses. Dropping them here
 * keeps a document saveable whatever was pasted into it.
 */
export function cleanContent(node: JSONContent): JSONContent {
  const keep = (attrs: Record<string, unknown> | undefined, rules: Record<string, Check>) =>
    attrs && Object.fromEntries(Object.entries(attrs).filter(([k, v]) => v !== null && rules[k]?.(v)));
  const result: JSONContent = { type: node.type };
  const attrs = keep(node.attrs, NODES[node.type!] ?? {});
  if (attrs && Object.keys(attrs).length) result.attrs = attrs;
  if (node.text !== undefined) result.text = node.text.replace(/\0/g, "").toWellFormed();
  if (node.marks?.length) {
    const marks = node.marks.map((m) => ({ type: m.type, attrs: keep(m.attrs, MARKS[m.type] ?? {}) }))
      .filter((m) => MARKS[m.type] && (m.type !== "link" || m.attrs?.href));
    if (marks.length) result.marks = marks.map((m) => m.attrs && Object.keys(m.attrs).length ? { type: m.type, attrs: m.attrs } : { type: m.type });
  }
  if (node.content) {
    result.content = node.content.filter((c) => c.type !== "image" || NODES.image.src(c.attrs?.src)).map(cleanContent);
    if (!result.content.length && ["doc", "blockquote", "listItem", "taskItem", "tableCell", "tableHeader"].includes(node.type!)) result.content = [{ type: "paragraph" }];
  }
  return result;
}
