import { expect, it } from "vitest";
import { schema, validateContent } from "@/lib/editor-schema";
import { findText } from "@/lib/editor-highlights";
import { mergeDocuments } from "@/lib/merge";
import { designSystem, roadmap, strategy, templates } from "@/lib/templates";

const doc = (...blocks: string[]) => ({ type: "doc", content: blocks.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) });

it.each([
  ["edits to different blocks", doc("a", "b", "c"), doc("A", "b", "c"), doc("a", "b", "C"), doc("A", "b", "C")],
  ["inserts and deletes", doc("a", "b", "c"), doc("new", "a", "b", "c"), doc("a", "b"), doc("new", "a", "b")],
  ["the same edit twice", doc("a"), doc("b"), doc("b"), doc("b")],
  ["only their edit", doc("a"), doc("a"), doc("b", "c"), doc("b", "c")],
])("merges %s", (_name, base, mine, theirs, expected) => { expect(mergeDocuments(base, mine, theirs)).toEqual(expected); });

it.each([
  ["both changed one block", doc("a", "b"), doc("x", "b"), doc("y", "b")],
  ["one deleted what the other edited", doc("a", "b"), doc("b"), doc("y", "b")],
])("refuses to guess when %s", (_name, base, mine, theirs) => { expect(mergeDocuments(base, mine, theirs)).toBeNull(); });

it("finds text across formatting, taking the query literally", () => {
  const node = schema.nodeFromJSON({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "He" }, { type: "text", text: "llo (a+b)", marks: [{ type: "bold" }] }] }] });
  expect(findText(node, "hello")).toEqual([{ from: 1, to: 6 }]);
  expect(findText(node, "(A+B)")).toHaveLength(1);
});

it("ships only valid templates", () => {
  for (const content of [strategy, roadmap, designSystem, ...templates.flatMap((t) => t.content ?? [])]) expect(() => validateContent(content)).not.toThrow();
});
