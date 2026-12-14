import { Extension } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export type Match = { from: number; to: number };
type Config = { query: string; active: number; quotes: { id: string; quote: string; position: number }[]; activeQuote: string | null };
type State = Config & { matches: Match[]; anchors: Map<string, Match>; decorations: DecorationSet };
export const highlightKey = new PluginKey<State>("folioHighlights");

/** Case-insensitive text search within each block, ignoring formatting boundaries. */
export function findText(doc: Node, query: string): Match[] {
  if (!query) return [];
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  const matches: Match[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const text = node.textBetween(0, node.content.size, undefined, "￼");
    for (const m of text.matchAll(pattern)) matches.push({ from: pos + 1 + m.index, to: pos + 1 + m.index + m[0].length });
    return false;
  });
  return matches;
}

function build(doc: Node, config: Config): State {
  const matches = findText(doc, config.query);
  const anchors = new Map<string, Match>();
  for (const { id, quote, position } of config.quotes) {
    // Repeated phrases: take the one nearest to where the comment was made.
    const nearest = findText(doc, quote).sort((a, b) => Math.abs(a.from - position) - Math.abs(b.from - position))[0];
    if (nearest) anchors.set(id, nearest);
  }
  const decorations = DecorationSet.create(doc, [
    ...[...anchors].map(([id, m]) => Decoration.inline(m.from, m.to, { class: `folio-comment${id === config.activeQuote ? " folio-comment-active" : ""}`, "data-comment": id })),
    ...matches.map((m, i) => Decoration.inline(m.from, m.to, { class: `folio-find${i === config.active ? " folio-find-active" : ""}` })),
  ]);
  return { ...config, matches, anchors, decorations };
}

/** Marks search results and commented text without touching the saved document. */
export const Highlights = Extension.create({
  name: "folioHighlights",
  addProseMirrorPlugins() {
    return [new Plugin<State>({
      key: highlightKey,
      state: {
        init: (_, { doc }) => build(doc, { query: "", active: 0, quotes: [], activeQuote: null }),
        apply: (tr, value) => {
          const change = tr.getMeta(highlightKey) as Partial<Config> | undefined;
          return change || tr.docChanged ? build(tr.doc, { ...value, ...change }) : value;
        },
      },
      props: { decorations: (state) => highlightKey.getState(state)?.decorations },
    })];
  },
});
