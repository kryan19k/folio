import { describe, expect, it } from "vitest";
import { cleanContent, validateContent, EMPTY_DOC } from "@/lib/editor-schema";
import { importText, MAX_IMPORT_BYTES } from "@/lib/import-text";
import { patchSchema, titleSchema } from "@/lib/validation";

const bytes = (s: string) => new TextEncoder().encode(s);
const para = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });

describe("import", () => {
  it("U01 turns CRLF text with blank lines into paragraphs", () => {
    const result = importText("notes.txt", bytes("\uFEFFOne\r\n\r\nTwo\r\n"));
    expect(result).toEqual({ title: "notes", content: { type: "doc", content: [para("One"), { type: "paragraph" }, para("Two")] } });
    expect(() => validateContent(result.content)).not.toThrow();
  });
  it("U01 derives a safe title", () => {
    expect(importText("C:\\tmp\\plan.MD", bytes("x")).title).toBe("plan");
    expect(importText(".txt", bytes("x")).title).toBe("Imported document");
    const long = importText(`${"a".repeat(119)}😀.txt`, bytes("x")).title;
    expect(titleSchema.safeParse(long).success).toBe(true);
  });
  it.each([
    ["extension", "a.docx", bytes("x"), 415],
    ["size", "a.txt", new Uint8Array(MAX_IMPORT_BYTES + 1).fill(97), 413],
    ["invalid UTF-8", "a.txt", new Uint8Array([0xc3, 0x28]), 415],
    ["binary", "a.txt", new Uint8Array([65, 0, 66]), 415],
    ["empty", "a.txt", bytes(" \r\n\t"), 400],
  ])("U02 rejects %s", (_name, file, data, status) => {
    expect(() => importText(file, data)).toThrow(expect.objectContaining({ status }));
  });
  it("U03 keeps markup as literal text", () => {
    const source = "<script>alert(1)</script> **bold**";
    expect(importText("a.md", bytes(source)).content.content).toEqual([para(source)]);
  });
});

describe("content validation", () => {
  const doc = (...content: unknown[]) => ({ type: "doc", content });
  const nested = (depth: number): unknown => depth ? { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph" }, nested(depth - 1)] }] } : { type: "paragraph" };
  it("accepts every supported node and mark", () => {
    const marks = ["bold", "italic", "underline"].map((type) => ({ type }));
    expect(() => validateContent(EMPTY_DOC)).not.toThrow();
    expect(() => validateContent(doc(
      { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Hi", marks }] },
      { type: "orderedList", attrs: { start: 1, type: null }, content: [{ type: "listItem", content: [para("a")] }] },
      { type: "paragraph", content: [{ type: "text", text: "a 😀" }, { type: "hardBreak" }] },
      nested(3),
    ))).not.toThrow();
  });
  it.each([
    ["null", null],
    ["non-doc root", para("x")],
    ["unknown node", doc({ type: "iframe" })],
    ["inline image data", doc({ type: "image", attrs: { src: "data:image/png;base64,AA" } })],
    ["image over http", doc({ type: "image", attrs: { src: "http://x.example/a.png" } })],
    ["script link", doc({ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href: "javascript:1" } }] }] })],
    ["unexpected attribute", doc({ type: "paragraph", attrs: { onclick: "x" } })],
    ["bad heading level", doc({ type: "heading", attrs: { level: 4 } })],
    ["malformed nesting", doc({ type: "listItem", content: [para("x")] })],
    ["empty doc", doc()],
    ["NUL text", doc(para("a\0b"))],
    ["too deep", doc(nested(20))],
    ["too many nodes", doc(...Array.from({ length: 30_001 }, () => ({ type: "paragraph" })))],
    ["too large", doc(para("a".repeat(2 * 1024 * 1024)))],
  ])("U04 rejects %s", (_name, value) => { expect(() => validateContent(value)).toThrow(); });
  it("cleans pasted content down to something that can be saved", () => {
    const cleaned = cleanContent(doc(
      { type: "paragraph", attrs: { onclick: "x" }, content: [{ type: "text", text: "a\0b", marks: [{ type: "link", attrs: { href: "javascript:1" } }, { type: "bold" }] }] },
      { type: "image", attrs: { src: "file:///c:/a.png" } },
    ) as never);
    expect(cleaned).toEqual(doc({ type: "paragraph", content: [{ type: "text", text: "ab", marks: [{ type: "bold" }] }] }));
    expect(() => validateContent(cleaned)).not.toThrow();
  });
  it("U05 validates titles and patches", () => {
    expect(titleSchema.safeParse("   ").success).toBe(false);
    expect(titleSchema.safeParse("a".repeat(121)).success).toBe(false);
    expect(patchSchema.safeParse({ expectedRevision: 0 }).success).toBe(false);
    expect(patchSchema.safeParse({ title: "x" }).success).toBe(false);
    expect(patchSchema.safeParse({ expectedRevision: 0, title: "x", ownerId: "y" }).success).toBe(false);
  });
});
