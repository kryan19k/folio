import { getSchema, type JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

// One extension list drives both the browser editor and server validation.
export const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    blockquote: false, code: false, codeBlock: false, horizontalRule: false,
    link: false, strike: false, trailingNode: false,
  }),
];
const schema = getSchema(extensions);

export const EMPTY_DOC: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };
export const MAX_CONTENT_BYTES = 1024 * 1024;
const MAX_DEPTH = 32;
const MAX_NODES = 20_000;
const NODES = new Set(["doc", "paragraph", "text", "heading", "bulletList", "orderedList", "listItem", "hardBreak"]);
const MARKS = new Set(["bold", "italic", "underline"]);
const NODE_KEYS = new Set(["type", "attrs", "content", "marks", "text"]);

export class ContentError extends Error {}
const fail = (message: string): never => { throw new ContentError(message); };
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// Postgres jsonb cannot store NUL or unpaired surrogates.
export const isStorableText = (s: string) =>
  !s.includes("\0") && !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);

function checkAttrs(type: string, attrs: unknown) {
  if (attrs === undefined) return type !== "heading" || fail("Headings need a level.");
  if (!isObject(attrs)) return fail("Invalid node attributes.");
  for (const [key, value] of Object.entries(attrs)) {
    const ok =
      (type === "heading" && key === "level" && [1, 2, 3].includes(value as number)) ||
      (type === "orderedList" && key === "start" && Number.isSafeInteger(value) && Math.abs(value as number) < 1e9) ||
      (type === "orderedList" && key === "type" && (value === null || ["1", "a", "A", "i", "I"].includes(value as string)));
    if (!ok) fail(`Unsupported attribute "${key}" on ${type}.`);
  }
  if (type === "heading" && !("level" in attrs)) fail("Headings need a level.");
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
    if (!isObject(node) || typeof node.type !== "string" || !NODES.has(node.type)) return fail("Unsupported content type.");
    for (const key of Object.keys(node)) if (!NODE_KEYS.has(key)) fail(`Unexpected field "${key}".`);
    checkAttrs(node.type, node.attrs);
    if (node.type === "text") {
      if (typeof node.text !== "string" || !node.text || !isStorableText(node.text)) fail("Invalid text.");
    } else if (node.text !== undefined) fail("Unexpected text.");
    if (node.marks !== undefined) {
      if (!Array.isArray(node.marks) || node.marks.length > MARKS.size) return fail("Invalid formatting.");
      for (const mark of node.marks) {
        if (!isObject(mark) || !MARKS.has(mark.type as string) || Object.keys(mark).length !== 1) fail("Unsupported formatting.");
      }
    }
    if (node.content !== undefined) {
      if (!Array.isArray(node.content)) return fail("Invalid content.");
      if (count + node.content.length > MAX_NODES) fail("This document has too many lines or blocks.");
      for (const child of node.content) stack.push({ node: child, depth: depth + 1 });
    }
  }
  if ((input as JSONContent).type !== "doc") fail("Content must be a document.");
  if (new TextEncoder().encode(JSON.stringify(input)).length > MAX_CONTENT_BYTES) fail("This document is larger than 1 MiB.");
  try {
    schema.nodeFromJSON(input).check();
  } catch {
    fail("The document structure is invalid.");
  }
  return input as JSONContent;
}
