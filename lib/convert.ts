import { generateJSON, type JSONContent } from "@tiptap/core";
import { api, sendJson } from "./api";
import { cleanContent, extensions } from "./editor-schema";
import type { DocumentSummary } from "./types";

const PLACEHOLDER = "https://import.invalid/";
const MAX_FILE = 10 * 1024 * 1024;
const readText = async (file: File) => {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()); }
  catch { throw new Error("That file is not UTF-8 text. Save it as UTF-8 and try again."); }
};

/** Shrinks large photos before upload; GIFs stay as they are to keep animation. */
export async function uploadImage(documentId: string, file: Blob): Promise<string> {
  let body: Blob = file;
  if (file.type !== "image/gif") {
    let bitmap: ImageBitmap;
    try { bitmap = await createImageBitmap(file); } catch { throw new Error("That file is not an image Folio can read."); }
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    body = await new Promise((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error("That image could not be processed.")), "image/webp", 0.85));
  }
  if (body.size > 2_000_000) throw new Error("That image is larger than 2 MB.");
  return (await api<{ src: string }>(`/api/documents/${documentId}/images`, { method: "POST", body })).src;
}

/** Converts a file in the browser. HTML is only ever parsed, never run, and the server validates the result. */
export async function importDocument(file: File): Promise<{ id: string; skipped: number }> {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (extension === "txt") {
    const body = new FormData();
    body.set("file", file);
    return { id: (await api<DocumentSummary>("/api/documents/import", { method: "POST", body })).id, skipped: 0 };
  }
  if (!["docx", "md", "html", "htm"].includes(extension)) throw new Error("Choose a .docx, .md, .html or .txt file.");
  if (file.size > MAX_FILE) throw new Error("That file is larger than 10 MB.");
  let html: string;
  if (extension === "docx") {
    const mammoth = (await import("mammoth")).default;
    try { html = (await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, { styleMap: ["u => u"] })).value; }
    catch { throw new Error("That Word file could not be read. Open it in Word, save it as .docx and try again."); }
  } else {
    const text = await readText(file);
    html = extension === "md" ? taskLists(await (await import("marked")).parse(text)) : text;
  }
  if (!html.trim()) throw new Error("That file is empty.");
  // The editor refuses embedded image data, so each picture gets a placeholder until it is uploaded.
  const pictures: string[] = [];
  const dom = new DOMParser().parseFromString(html, "text/html");
  for (const img of dom.querySelectorAll<HTMLImageElement>('img[src^="data:image/"]')) img.setAttribute("src", `${PLACEHOLDER}${pictures.push(img.getAttribute("src")!) - 1}`);
  const content = generateJSON(dom.body.innerHTML, extensions) as JSONContent;
  const title = file.name.replace(/\.[^.]+$/, "").trim().slice(0, 120).toWellFormed() || "Imported document";

  const embedded: JSONContent[] = [];
  const walk = (node: JSONContent) => { if (node.type === "image" && String(node.attrs?.src).startsWith(PLACEHOLDER)) embedded.push(node); node.content?.forEach(walk); };
  walk(content);
  if (!embedded.length) return { id: (await sendJson<DocumentSummary>("/api/documents", "POST", { title, content: cleanContent(content) })).id, skipped: 0 };
  // Images belong to a document, so it has to exist before they can be stored.
  const created = await sendJson<DocumentSummary>("/api/documents", "POST", { title });
  let skipped = 0;
  for (const node of embedded) {
    try { node.attrs!.src = await uploadImage(created.id, await (await fetch(pictures[Number(node.attrs!.src.slice(PLACEHOLDER.length))])).blob()); }
    catch { skipped++; node.attrs!.src = ""; } // cleanContent drops it
  }
  await sendJson(`/api/documents/${created.id}`, "PATCH", { expectedRevision: created.revision, content: cleanContent(content) });
  return { id: created.id, skipped };
}

/** Rewrites Markdown "- [x]" output into the editor's checklist markup. */
function taskLists(html: string) {
  const dom = new DOMParser().parseFromString(html, "text/html");
  for (const list of dom.querySelectorAll("ul")) {
    const items = [...list.children] as HTMLElement[];
    const box = (li: HTMLElement) => li.querySelector<HTMLInputElement>(":scope > input[type=checkbox], :scope > p > input[type=checkbox]");
    if (!items.length || !items.every(box)) continue;
    list.dataset.type = "taskList";
    for (const li of items) {
      const input = box(li)!;
      li.dataset.type = "taskItem";
      li.dataset.checked = String(input.hasAttribute("checked"));
      input.remove();
    }
  }
  return dom.body.innerHTML;
}

export function download(name: string, data: Blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(data);
  link.download = name.replace(/[\\/:*?"<>|]/g, "-");
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const EXPORT_CSS = "body{max-width:760px;margin:3rem auto;padding:0 1rem;font:16px/1.6 system-ui,sans-serif}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:.4rem .6rem;text-align:left}img{max-width:100%}blockquote{border-left:3px solid #4f46e5;margin-left:0;padding-left:1rem}ul[data-type=taskList]{list-style:none;padding-left:0}ul[data-type=taskList] li{display:flex;gap:.5rem}";
export function exportHtml(title: string, body: string) {
  return new Blob([`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${EXPORT_CSS}</style></head><body>${body}</body></html>`], { type: "text/html" });
}

export async function exportDocx(title: string, doc: JSONContent): Promise<Blob> {
  const d = await import("docx");
  const HEADINGS = [d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2, d.HeadingLevel.HEADING_3];
  const ALIGN = { left: d.AlignmentType.LEFT, center: d.AlignmentType.CENTER, right: d.AlignmentType.RIGHT, justify: d.AlignmentType.JUSTIFIED };
  const hex = (color?: string | null) => /^#[0-9a-f]{6}$/i.test(color ?? "") ? color!.slice(1) : undefined;
  let lists = 0;

  type Run = InstanceType<typeof d.TextRun> | InstanceType<typeof d.ExternalHyperlink>;
  const runs = (nodes: JSONContent[] = []): Run[] => nodes.map((n) => {
    if (n.type === "hardBreak") return new d.TextRun({ break: 1 });
    const marks = new Map(n.marks?.map((m) => [m.type, m.attrs ?? {}]));
    const style = marks.get("textStyle");
    const px = /^([\d.]+)px$/.exec(style?.fontSize ?? "")?.[1];
    const highlight = marks.has("highlight") ? hex(marks.get("highlight")?.color) ?? "FDE68A" : undefined;
    const link = marks.get("link")?.href as string | undefined;
    const run = new d.TextRun({
      text: n.text ?? "", bold: marks.has("bold"), italics: marks.has("italic"), strike: marks.has("strike"),
      underline: marks.has("underline") || link ? {} : undefined, subScript: marks.has("subscript"), superScript: marks.has("superscript"),
      color: link ? "4338CA" : hex(style?.color), size: px ? Math.round(Number(px) * 1.5) : undefined,
      font: marks.has("code") ? "Consolas" : style?.fontFamily?.split(",")[0].replace(/["']/g, "").trim() || undefined,
      shading: highlight ? { type: d.ShadingType.CLEAR, fill: highlight, color: "auto" } : undefined,
    });
    return link ? new d.ExternalHyperlink({ link, children: [run] }) : run;
  });

  type Block = InstanceType<typeof d.Paragraph> | InstanceType<typeof d.Table>;
  type Options = { numbering?: { reference: string; level: number; instance?: number }; prefix?: string; quote?: boolean; indent?: number };
  const paragraph = (n: JSONContent, o: Options = {}) => new d.Paragraph({
    children: [...(o.prefix ? [new d.TextRun(o.prefix)] : []), ...runs(n.content)],
    heading: n.type === "heading" ? HEADINGS[(n.attrs?.level ?? 1) - 1] : undefined,
    alignment: ALIGN[n.attrs?.textAlign as keyof typeof ALIGN], numbering: o.numbering,
    spacing: { after: 120, ...(n.attrs?.lineHeight ? { line: Math.round(Number(n.attrs.lineHeight) * 240) } : {}) },
    indent: o.numbering ? undefined : { left: ((n.attrs?.indent ?? 0) + (o.quote ? 1 : 0) + (o.indent ?? 0)) * 480 },
    border: o.quote ? { left: { style: d.BorderStyle.SINGLE, size: 18, color: "4F46E5", space: 12 } } : undefined,
  });
  const image = async (n: JSONContent): Promise<Block[]> => {
    try {
      const bitmap = await createImageBitmap(await (await fetch(n.attrs!.src)).blob());
      const canvas = Object.assign(document.createElement("canvas"), { width: bitmap.width, height: bitmap.height });
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
      const png = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => b ? ok(b) : no(), "image/png"));
      const width = Math.min(600, n.attrs?.width ?? bitmap.width);
      return [new d.Paragraph({ children: [new d.ImageRun({ type: "png", data: await png.arrayBuffer(), transformation: { width, height: width * bitmap.height / bitmap.width } })] })];
    } catch { return [new d.Paragraph(`[Image: ${n.attrs?.alt || n.attrs?.src}]`)]; }
  };
  const blocks = async (nodes: JSONContent[] = [], level = 0, o: Options = {}): Promise<Block[]> => {
    const out: Block[] = [];
    for (const n of nodes) {
      if (n.type === "paragraph" || n.type === "heading") out.push(paragraph(n, o));
      else if (n.type === "blockquote") out.push(...await blocks(n.content, level, { quote: true }));
      else if (n.type === "codeBlock") for (const line of (n.content?.[0]?.text ?? "").split("\n")) out.push(new d.Paragraph({ children: [new d.TextRun({ text: line, font: "Consolas" })] }));
      else if (n.type === "horizontalRule") out.push(new d.Paragraph({ border: { bottom: { style: d.BorderStyle.SINGLE, size: 6, color: "CCCCCC", space: 1 } } }));
      else if (n.type === "image") out.push(...await image(n));
      else if (n.type === "bulletList" || n.type === "orderedList" || n.type === "taskList") {
        const instance = ++lists;
        for (const item of n.content ?? []) {
          const [first, ...rest] = item.content ?? [];
          if (first) out.push(paragraph(first, n.type === "taskList" ? { prefix: item.attrs?.checked ? "☑ " : "☐ ", indent: level }
            : { numbering: { reference: n.type === "orderedList" ? "numbers" : "bullets", level: Math.min(level, 8), instance } }));
          out.push(...await blocks(rest, level + 1, { indent: level + 1 }));
        }
      } else if (n.type === "table") {
        const rows = [];
        for (const row of n.content ?? []) {
          const cells = [];
          for (const cell of row.content ?? []) cells.push(new d.TableCell({
            children: await blocks(cell.content), columnSpan: cell.attrs?.colspan ?? 1, rowSpan: cell.attrs?.rowspan ?? 1,
            shading: cell.type === "tableHeader" ? { type: d.ShadingType.CLEAR, fill: "F0F0FA", color: "auto" } : undefined,
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
          }));
          rows.push(new d.TableRow({ children: cells, tableHeader: !!row.content?.every((c) => c.type === "tableHeader") }));
        }
        out.push(new d.Table({ rows, width: { size: 100, type: d.WidthType.PERCENTAGE } }), new d.Paragraph(""));
      }
    }
    return out;
  };
  const levels = (ordered: boolean) => Array.from({ length: 9 }, (_, i) => ({
    level: i, format: ordered ? [d.LevelFormat.DECIMAL, d.LevelFormat.LOWER_LETTER, d.LevelFormat.LOWER_ROMAN][i % 3] : d.LevelFormat.BULLET,
    text: ordered ? `%${i + 1}.` : "•", alignment: d.AlignmentType.LEFT, style: { paragraph: { indent: { left: 480 * (i + 1), hanging: 280 } } },
  }));
  return d.Packer.toBlob(new d.Document({
    title, creator: "Folio", styles: { default: { document: { run: { font: "Calibri", size: 24 } } } },
    numbering: { config: [{ reference: "bullets", levels: levels(false) }, { reference: "numbers", levels: levels(true) }] },
    sections: [{ children: await blocks(doc.content) }],
  }));
}
