import type { JSONContent } from "@tiptap/core";

export const MAX_IMPORT_BYTES = 512 * 1024;

export class ImportError extends Error {
  constructor(public status: 400 | 413 | 415, message: string) { super(message); }
}

/** Plain text only: markup of any kind stays literal characters. */
export function importText(filename: string, bytes: Uint8Array): { title: string; content: JSONContent } {
  if (!/\.(txt|md)$/i.test(filename)) throw new ImportError(415, "Choose a .txt or .md file.");
  if (bytes.byteLength > MAX_IMPORT_BYTES) throw new ImportError(413, "That file is larger than 512 KiB.");
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); // also strips a BOM
  } catch {
    throw new ImportError(415, "That file is not UTF-8 text. Save it as UTF-8 and try again.");
  }
  if (/[\x00-\x08\x0E-\x1F\x7F]/.test(text)) throw new ImportError(415, "That file contains binary data, not plain text.");
  if (!text.trim()) throw new ImportError(400, "That file is empty.");

  const lines = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n");
  const base = filename.split(/[\\/]/).pop()!.replace(/\.(txt|md)$/i, "").replace(/\p{C}/gu, "").trim();
  return {
    title: base.slice(0, 120).replace(/[\uD800-\uDBFF]$/, "").trim() || "Imported document",
    content: {
      type: "doc",
      content: lines.map((line) => line ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" }),
    },
  };
}
