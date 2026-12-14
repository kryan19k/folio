import { Extension, type Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { PageSetup } from "./types";

const INCH = 96;
/** Space between two sheets on screen. */
export const SHEET_GAP = 24;
const PAPER = { letter: [8.5, 11], a4: [8.27, 11.69], legal: [8.5, 14] };
export const DEFAULT_PAGE: PageSetup = { size: "letter", landscape: false, margins: { top: 1, right: 1, bottom: 1, left: 1 }, header: "", footer: "", numbers: true };

/** Paper size and margins in pixels at 100%. */
export function measurePage({ size, landscape, margins }: PageSetup) {
  const [short, long] = PAPER[size];
  const px = (inches: number) => Math.round(inches * INCH);
  const [width, height] = (landscape ? [long, short] : [short, long]).map(px);
  const [top, right, bottom, left] = [margins.top, margins.right, margins.bottom, margins.left].map(px);
  return { width, height, top, right, bottom, left, body: Math.max(INCH, height - top - bottom) };
}

/** A piece that stays whole, with its offsets as if there were no page gaps. */
export type Piece = { pos: number; top: number; bottom: number; forced?: boolean };
export type Break = { pos: number; fill: number; page: number };

/** Decides which pieces start a new page. A piece taller than a page runs on over the next ones. */
export function paginate(pieces: Piece[], body: number) {
  const breaks: Break[] = [];
  let start = pieces[0]?.top ?? 0, previous = start, page = 1;
  for (const piece of pieces) {
    if (previous > start && (piece.forced || piece.bottom - start > body)) {
      breaks.push({ pos: piece.pos, fill: Math.max(0, Math.round(body - (previous - start))), page });
      start = previous;
      page++;
    }
    while (piece.bottom - start > body) { start += body; page++; }
    previous = piece.bottom;
  }
  return { breaks, pages: page, fill: Math.max(0, Math.round(body - (previous - start))) };
}

type State = { page: PageSetup | null; breaks: Break[]; decorations: DecorationSet };
export const paginationKey = new PluginKey<State>("folioPagination");

function gap(page: PageSetup, { fill, page: number }: Break) {
  const size = measurePage(page);
  const el = (className: string, ...children: (HTMLElement | string)[]) => { const d = document.createElement("div"); d.className = className; d.append(...children); return d; };
  const footer = el("folio-sheet-edge folio-sheet-footer", el("", page.footer), el("", page.numbers ? String(number) : ""));
  footer.style.height = `${size.bottom}px`;
  const between = el("folio-sheet-gap");
  between.style.height = `${SHEET_GAP}px`;
  const header = el("folio-sheet-edge folio-sheet-header", el("", page.header));
  header.style.height = `${size.top}px`;
  const sheet = el("folio-sheet-break", footer, between, header);
  Object.assign(sheet.style, { left: `${-size.left}px`, right: `${-size.right}px`, paddingTop: `${fill}px` });
  for (const edge of [footer, header]) Object.assign(edge.style, { paddingLeft: `${size.left}px`, paddingRight: `${size.right}px` });
  const spacer = el("folio-page-gap", sheet);
  spacer.style.height = `${fill + size.bottom + SHEET_GAP + size.top}px`;
  spacer.setAttribute("aria-hidden", "true");
  return spacer;
}
const decorate = (doc: Node, page: PageSetup | null, breaks: Break[]) => DecorationSet.create(doc, page ? breaks.map((b) =>
  Decoration.widget(b.pos, () => gap(page, b), { side: -1, key: `${b.page}:${b.fill}:${JSON.stringify(page)}`, ignoreSelection: true })) : []);

/** Shows where pages end. Only drawn on screen, never part of the document. */
export const Pagination = Extension.create({
  name: "folioPagination",
  addProseMirrorPlugins: () => [new Plugin<State>({
    key: paginationKey,
    state: {
      init: () => ({ page: null, breaks: [], decorations: DecorationSet.empty }),
      apply: (tr, value) => {
        const next = tr.getMeta(paginationKey) as Pick<State, "page" | "breaks"> | undefined;
        if (next) return { ...next, decorations: decorate(tr.doc, next.page, next.breaks) };
        return tr.docChanged ? { ...value, decorations: value.decorations.map(tr.mapping, tr.doc) } : value;
      },
    },
    props: { decorations: (state) => paginationKey.getState(state)?.decorations },
  })],
});

/** Measures the editor and places page breaks. Returns the page count and the blank space left on the last page. */
export function layoutPages(editor: Editor, page: PageSetup | null, notes: HTMLElement | null) {
  const { view, state } = editor;
  const current = paginationKey.getState(state);
  const apply = (breaks: Break[]) => {
    if (current?.page !== page || JSON.stringify(current?.breaks) !== JSON.stringify(breaks)) view.dispatch(state.tr.setMeta(paginationKey, { page, breaks }).setMeta("addToHistory", false));
  };
  if (!page) { apply([]); return { pages: 1, fill: 0 }; }
  // Rectangles include zoom, so everything is divided by the scale actually drawn.
  const size = measurePage(page), box = view.dom.getBoundingClientRect();
  const scale = box.width / (size.width - size.left - size.right) || 1;
  const gaps = [...view.dom.querySelectorAll(".folio-page-gap")].map((g) => g.getBoundingClientRect());
  const rect = (el: Element) => {
    const { top, bottom } = el.getBoundingClientRect();
    const above = gaps.reduce((sum, g) => sum + (g.top < top ? g.height : 0), 0);
    return { top: (top - box.top - above) / scale, bottom: (bottom - box.top - above) / scale };
  };
  const pieces: Piece[] = [];
  let forced = false;
  const add = (pos: number, at = pos) => {
    const el = view.nodeDOM(pos);
    if (!(el instanceof HTMLElement)) return;
    pieces.push({ pos: at, ...rect(el), forced });
    forced = false;
  };
  state.doc.forEach((node, pos) => {
    if (/List$/.test(node.type.name)) node.forEach((_item, offset, i) => add(pos + 1 + offset, i ? undefined : pos));
    else add(pos);
    if (node.type.name === "pageBreak") forced = true;
  });
  if (notes?.offsetHeight) pieces.push({ pos: state.doc.content.size, ...rect(notes), forced });
  const { breaks, ...rest } = paginate(pieces, size.body);
  apply(breaks);
  return rest;
}

/** Text for a CSS content property. Every unusual character is escaped, so nothing can end the string. */
const cssText = (s: string) => `"${s.replace(/[^a-zA-Z0-9 ]/gu, (c) => `\\${c.codePointAt(0)!.toString(16)} `)}"`;
export function printCss(page: PageSetup | null) {
  if (!page) return "@page { margin: 18mm 16mm; }";
  const { margins: m, size, landscape } = page;
  return `@page { size: ${size} ${landscape ? "landscape" : "portrait"}; margin: ${m.top}in ${m.right}in ${m.bottom}in ${m.left}in;
    @top-left { content: ${cssText(page.header)}; } @bottom-left { content: ${cssText(page.footer)}; } ${page.numbers ? "@bottom-right { content: counter(page); }" : ""} }`;
}
