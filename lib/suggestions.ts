import { Extension } from "@tiptap/core";
import { ChangeSet } from "@tiptap/pm/changeset";
import type { Mark, Node } from "@tiptap/pm/model";
import { Plugin, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { ySyncPluginKey } from "@tiptap/y-tiptap";
import type { Person } from "./types";

/** Stands for a paragraph break inside a suggestion until someone accepts it. */
export const BREAK = " ";
export type Suggestion = { id: string; author: string; name: string; at: string; added: string; removed: string; from: number; to: number };

const marksOf = (node: Node) => node.marks.filter((m) => m.type.name === "insertion" || m.type.name === "deletion");

/** Every open suggestion, in document order. */
export function listSuggestions(doc: Node): Suggestion[] {
  const found = new Map<string, Suggestion>();
  doc.descendants((node, pos) => {
    if (!node.isText) return;
    for (const { type, attrs } of marksOf(node)) {
      const s = found.get(attrs.id) ?? { id: attrs.id, author: attrs.author, name: attrs.name ?? "Someone", at: attrs.at, added: "", removed: "", from: pos, to: pos };
      s[type.name === "insertion" ? "added" : "removed"] += node.text;
      s.to = pos + node.nodeSize;
      found.set(attrs.id, s);
    }
  });
  return [...found.values()];
}

/** Accepts or rejects suggestions. Null means all of them. */
export function settle(state: EditorState, ids: string[] | null, accept: boolean): Transaction {
  const { tr, doc, schema } = state;
  const pieces: { node: Node; pos: number; inCode: boolean }[] = [];
  doc.descendants((node, pos, parent) => { if (node.isText && marksOf(node).some((m) => !ids || ids.includes(m.attrs.id))) pieces.push({ node, pos, inCode: !!parent?.type.spec.code }); });
  // Last first, so earlier positions stay valid.
  for (const { node, pos, inCode } of pieces.reverse()) {
    const marks = marksOf(node).filter((m) => !ids || ids.includes(m.attrs.id)), end = pos + node.nodeSize;
    if (marks.some((m) => (m.type.name === "deletion") === accept)) { tr.delete(pos, end); continue; }
    for (const m of marks) tr.removeMark(pos, end, m);
    if (marks.some((m) => m.type.name === "insertion")) for (let i = node.text!.length - 1; i >= 0; i--) {
      if (node.text![i] !== BREAK) continue;
      if (inCode) tr.insertText("\n", pos + i, pos + i + 1);
      else {
        tr.delete(pos + i, pos + i + 1);
        const item = tr.doc.resolve(pos + i).node(-1).type; // in a list, a new line is a new item
        const inList = item.name === "listItem" || item.name === "taskItem";
        tr.split(pos + i, inList ? 2 : 1, [...(inList ? [{ type: item }] : []), { type: schema.nodes.paragraph }]);
      }
    }
  }
  return tr.setMeta("direct", true);
}

/** The text a change added, or null if it added something that cannot be suggested, such as a picture. */
function addedText(doc: Node, from: number, to: number) {
  let text = "", supported = true;
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.isText) text += node.text!.slice(Math.max(0, from - pos), to - pos);
    else if (node.type.name === "hardBreak" || (node.isTextblock && pos >= from)) text += BREAK;
    else if (node.isLeaf) supported = false;
  });
  return supported ? text.replace(/\n/g, BREAK) : null;
}

/** Rewrites an ordinary edit as a suggestion. Null means the edit cannot be suggested. */
export function suggest(state: EditorState, edit: Transaction, author: Person, at = new Date().toISOString()): Transaction | null {
  const changes = ChangeSet.create(edit.before).addSteps(edit.doc, edit.mapping.maps, null).changes;
  if (!changes.length) return null; // formatting only
  const { tr, doc, schema } = state;
  const { insertion, deletion } = schema.marks;
  const mine = (node: Node | null | undefined) => node?.isText ? marksOf(node).find((m) => m.attrs.author === author.id) : undefined;
  let caret = 0;
  for (const { fromA, toA, fromB, toB } of [...changes].reverse()) {
    const text = addedText(edit.doc, fromB, toB);
    if (text === null) return null;
    let removable = true;
    const removed: { pos: number; end: number; own: boolean; done: boolean }[] = [];
    doc.nodesBetween(fromA, toA, (node, pos) => {
      if (node.isText) removed.push({ pos: Math.max(pos, fromA), end: Math.min(pos + node.nodeSize, toA), own: mine(node)?.type === insertion, done: !!deletion.isInSet(node.marks) });
      else if (node.isLeaf) removable = false;
    });
    if (!removable) return null;
    if (!text && !removed.length) continue; // joining or removing empty lines: nothing to show as text

    // Neighbouring edits by the same person form one suggestion.
    const at$ = TextSelection.near(doc.resolve(toA), -1).$to;
    const near = mine(doc.resolve(fromA).nodeBefore) ?? mine(at$.nodeBefore) ?? mine(doc.resolve(toA).nodeAfter);
    const attrs = { id: near?.attrs.id ?? crypto.randomUUID(), author: author.id, name: author.name, at: near?.attrs.at ?? at };
    if (text) {
      const base = (state.storedMarks ?? at$.marks()).filter((m: Mark) => m.type !== insertion && m.type !== deletion);
      const allowed = base.filter((m) => at$.parent.type.allowsMarkType(m.type));
      tr.insert(at$.pos, schema.text(text, insertion.create(attrs).addToSet(allowed)));
    }
    let gone = 0;
    for (const r of removed.reverse()) {
      if (r.own) { tr.delete(r.pos, r.end); gone += r.end - r.pos; }
      else if (!r.done) tr.addMark(r.pos, r.end, deletion.create(attrs));
    }
    const forward = state.selection.empty && state.selection.head <= fromA;
    caret = text ? at$.pos + text.length - gone : forward ? toA - gone : fromA;
  }
  if (changes.length === 1 && (tr.docChanged || caret)) tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(caret, tr.doc.content.size)), -1));
  return tr.setMeta("direct", true).scrollIntoView();
}

export type SuggestingOptions = { isOn: () => boolean; author: Person | null; onRefused: () => void };

/**
 * While suggesting, every edit on this screen becomes marked text instead of a change.
 * Transactions marked "direct" and other people's edits pass through.
 */
export const Suggesting = Extension.create<SuggestingOptions>({
  name: "suggesting",
  priority: 1000, // ahead of shortcuts that turn "# " into a heading
  addOptions: () => ({ isOn: () => false, author: null, onRefused: () => {} }),
  dispatchTransaction({ transaction, next }) {
    const { isOn, author, onRefused } = this.options;
    if (!transaction.docChanged || !isOn() || !author || transaction.getMeta("direct") || transaction.getMeta(ySyncPluginKey)) return next(transaction);
    const suggestion = suggest(this.editor.state, transaction, author);
    if (suggestion) next(suggestion);
    else { onRefused(); next(this.editor.state.tr); } // redraws what the browser may have changed
  },
  addProseMirrorPlugins() {
    const { isOn } = this.options;
    return [new Plugin({
      props: {
        handleTextInput: (view, from, to, text) => {
          if (!isOn()) return false;
          view.dispatch(view.state.tr.insertText(text, from, to));
          return true;
        },
        decorations: ({ doc }) => {
          const breaks: Decoration[] = [];
          doc.descendants((node, pos) => {
            if (!node.isText || !node.text!.includes(BREAK)) return;
            [...node.text!].forEach((c, i) => { if (c === BREAK) breaks.push(Decoration.widget(pos + i + 1, () => {
              const mark = document.createElement("span");
              mark.className = "folio-break";
              mark.append("¶", document.createElement("br"));
              return mark;
            }, { side: -1, key: "break" })); });
          });
          return DecorationSet.create(doc, breaks);
        },
      },
    })];
  },
});
