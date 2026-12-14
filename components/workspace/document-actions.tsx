"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Upload } from "lucide-react";
import { api, messageOf, sendJson } from "@/lib/api";
import { MAX_IMPORT_BYTES } from "@/lib/import-text";

export function DocumentActions() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"create" | "import" | null>(null);
  const [error, setError] = useState("");

  async function run(kind: "create" | "import", request: () => Promise<{ id: string }>) {
    if (busy) return;
    setBusy(kind);
    setError("");
    try { router.push(`/documents/${(await request()).id}`); } // stays busy until the new page replaces this one
    catch (e) { setError(messageOf(e)); setBusy(null); }
  }
  function importFile(file: File) {
    if (file.size > MAX_IMPORT_BYTES) return setError("That file is larger than 512 KiB.");
    const body = new FormData();
    body.set("file", file);
    void run("import", () => api("/api/documents/import", { method: "POST", body }));
  }
  return (
    <div className="sm:text-right">
      <div className="flex gap-2 sm:justify-end">
        <button className="btn" disabled={!!busy} onClick={() => input.current?.click()} aria-describedby="import-help">
          <Upload size={16} aria-hidden />{busy === "import" ? "Importing…" : "Import"}
        </button>
        <button className="btn-primary" disabled={!!busy} onClick={() => run("create", () => sendJson("/api/documents", "POST", {}))}>
          <Plus size={16} aria-hidden />{busy === "create" ? "Creating…" : "New document"}
        </button>
      </div>
      <input ref={input} type="file" accept=".txt,.md" hidden aria-label="Import file"
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) importFile(file); }} />
      <p id="import-help" className="mt-1.5 text-sm text-muted">Import .txt or .md as plain text, up to 512 KiB</p>
      <p role="alert" className="mt-1 text-sm text-bad empty:hidden">{error}</p>
    </div>
  );
}
