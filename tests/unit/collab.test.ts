import { EditorState } from "@tiptap/pm/state";
import type { JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { openHistory, readContent } from "@/lib/collab";
import { validateContent, schema } from "@/lib/editor-schema";
import { BREAK, listSuggestions, settle, suggest } from "@/lib/suggestions";

const p = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const doc = (...content: JSONContent[]) => ({ type: "doc", content });
const texts = (content: JSONContent) => content.content!.map((b) => (b.content ?? []).map((t) => t.text).join(""));

describe("shared history", () => {
  const firstText = (d: Y.Doc, i: number) => (d.getXmlFragment("content").get(i) as Y.XmlElement).get(0) as Y.XmlText;
  it("merges two people who opened the same document and typed in the same paragraph", () => {
    const start = doc(p("Hello world"), p("Second"));
    const [a, b] = [openHistory(start, null), openHistory(start, null)];
    firstText(a, 0).insert(0, "A ");
    firstText(b, 0).insert(11, " B");
    firstText(b, 1).insert(0, "The ");
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    expect(texts(readContent(a))).toEqual(["A Hello world B", "The Second"]);
    expect(readContent(b)).toEqual(readContent(a));
    expect(() => validateContent(readContent(a))).not.toThrow();
  });
});

describe("suggestions", () => {
  const author = { id: "00000000-0000-4000-8000-000000000001", name: "Bob", email: "b@example.com" };
  const open = (content: JSONContent) => EditorState.create({ doc: schema.nodeFromJSON(content) });
  const edit = (state: EditorState, change: (tr: EditorState["tr"]) => EditorState["tr"]) => state.apply(suggest(state, change(state.tr), author)!);
  const text = (state: EditorState) => texts(state.doc.toJSON());

  it("turns typing over a selection into one replacement", () => {
    const next = edit(open(doc(p("Ship in March"))), (tr) => tr.insertText("April", 9, 14));
    expect(text(next)).toEqual(["Ship in MarchApril"]);
    expect(listSuggestions(next.doc)).toMatchObject([{ added: "April", removed: "March", name: "Bob" }]);
    expect(() => validateContent(next.doc.toJSON())).not.toThrow();
    expect(text(next.apply(settle(next, null, true)))).toEqual(["Ship in April"]);
    expect(text(next.apply(settle(next, null, false)))).toEqual(["Ship in March"]);
  });
  it("groups letters typed one after another, and really removes your own", () => {
    let state = open(doc(p("ab")));
    state = edit(state, (tr) => tr.insertText("x", 2));
    state = edit(state, (tr) => tr.insertText("y", 3));
    expect(listSuggestions(state.doc)).toMatchObject([{ added: "xy", removed: "" }]);
    state = edit(state, (tr) => tr.delete(2, 4));
    expect(text(state)).toEqual(["ab"]);
    expect(listSuggestions(state.doc)).toEqual([]);
  });
  it("keeps both paragraphs when a deletion crosses them", () => {
    const next = edit(open(doc(p("one two"), p("three"))), (tr) => tr.delete(5, 13));
    expect(text(next)).toEqual(["one two", "three"]);
    expect(listSuggestions(next.doc)[0].removed).toBe("twothr");
    expect(text(next.apply(settle(next, null, true)))).toEqual(["one ", "ee"]);
  });
  it("suggests a paragraph break and makes it real when accepted", () => {
    const next = edit(open(doc(p("onetwo"))), (tr) => tr.split(4));
    expect(text(next)).toEqual([`one${BREAK}two`]);
    expect(text(next.apply(settle(next, null, true)))).toEqual(["one", "two"]);
    expect(text(next.apply(settle(next, null, false)))).toEqual(["onetwo"]);
  });
  it("makes a new bullet from a line suggested inside a list", () => {
    const next = edit(open(doc({ type: "bulletList", content: [{ type: "listItem", content: [p("onetwo")] }] })), (tr) => tr.split(6));
    const list = next.apply(settle(next, null, true)).doc.firstChild!;
    expect([list.childCount, list.textBetween(0, list.content.size, "|")]).toEqual([2, "one|two"]);
  });
  it("settles one suggestion and leaves the rest", () => {
    let state = edit(open(doc(p("one"), p("two"))), (tr) => tr.insertText("1", 4));
    state = edit(state, (tr) => tr.insertText("2", state.doc.content.size - 1));
    const [first] = listSuggestions(state.doc);
    state = state.apply(settle(state, [first.id], false));
    expect(text(state)).toEqual(["one", "two2"]);
    expect(listSuggestions(state.doc)).toHaveLength(1);
  });
  it("refuses formatting and pictures", () => {
    const state = open(doc(p("one")));
    expect(suggest(state, state.tr.addMark(1, 3, schema.marks.bold.create()), author)).toBeNull();
    expect(suggest(state, state.tr.insert(5, schema.nodes.horizontalRule.create()), author)).toBeNull();
  });
});
