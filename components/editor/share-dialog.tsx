"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link2, X } from "lucide-react";
import { api, messageOf, sendJson } from "@/lib/api";
import type { Person } from "@/lib/types";

type Shares = { viewers: Person[]; available: Person[] };

export function ShareDialog({ documentId, ownerName, onClose }: { documentId: string; ownerName: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const path = `/api/documents/${documentId}/shares`;
  const [shares, setShares] = useState<Shares>();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean }>();

  const load = useCallback(() => api<Shares>(path).then(setShares, (e) => setNotice({ text: messageOf(e), bad: true })), [path]);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); void load(); }, [load]);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setNotice(undefined);
    try { setNotice({ text: await action() }); await load(); }
    catch (e) { setNotice({ text: messageOf(e), bad: true }); }
    finally { setBusy(false); }
  }
  const grant = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const person = await sendJson<Person>(path, "POST", { email });
      setEmail("");
      return `${person.name} can now view this document.`;
    });
  };
  const revoke = (person: Person) => run(async () => {
    await api(`${path}/${person.id}`, { method: "DELETE" });
    return `${person.name} no longer has access.`;
  });
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.href); setNotice({ text: "Link copied. It only works for people with access." }); }
    catch { setNotice({ text: "Copying was blocked. Copy the address from your browser.", bad: true }); }
  };

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="share-title" className="w-[calc(100%-2rem)] max-w-md rounded-xl bg-white p-6 text-ink shadow-xl">
      <div className="flex items-center justify-between">
        <h2 id="share-title" className="text-lg font-semibold">Share document</h2>
        <button aria-label="Close" className="rounded-lg p-2 hover:bg-canvas" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </div>
      <p className="mt-1 text-sm text-muted">People need to sign in to Folio to open it. No email is sent.</p>
      <form onSubmit={grant} className="mt-4">
        <label htmlFor="share-email" className="text-sm font-medium">Email</label>
        <div className="mt-1 flex gap-2">
          <input id="share-email" type="email" required list="share-people" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} className="field h-9" placeholder="bob@example.com" />
          <datalist id="share-people">{shares?.available.map((p) => <option key={p.id} value={p.email}>{p.name}</option>)}</datalist>
          <button className="btn-primary" disabled={busy}>Grant access</button>
        </div>
      </form>
      <p role="status" className={`mt-2 min-h-5 text-sm ${notice?.bad ? "text-bad" : "text-good"}`}>{notice?.text}</p>
      <h3 className="mt-3 text-sm font-medium">People with access</h3>
      <ul className="mt-1 divide-y divide-line text-sm">
        <li className="flex items-center justify-between py-2.5"><span>{ownerName} (you)</span><span className="text-muted">Owner</span></li>
        {!shares && !notice?.bad && <li className="py-2.5 text-muted">Loading…</li>}
        {shares?.viewers.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1 truncate">{p.name} <span className="text-muted">{p.email}</span></span>
            <span className="text-muted">Can view</span>
            <button className="text-bad underline disabled:opacity-60" disabled={busy} onClick={() => revoke(p)} aria-label={`Remove ${p.name}`}>Remove</button>
          </li>
        ))}
      </ul>
      <button className="btn mt-4" onClick={copy}><Link2 size={16} aria-hidden />Copy link</button>
    </dialog>
  );
}
