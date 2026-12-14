"use client";
import { useCallback, useEffect, useState } from "react";
import { DropdownMenu, Popover } from "radix-ui";
import { Check, ChevronDown, Eye, Link2, Mail, Pencil, UserMinus, X } from "lucide-react";
import { api, messageOf, sendJson } from "@/lib/api";
import type { Member, Person, Role } from "@/lib/types";
import { Avatar } from "@/components/ui";
import { useWorkspace } from "@/components/workspace/workspace";

type Shares = { members: Member[]; available: Person[] };
const ROLES = [{ value: "viewer" as const, label: "Viewer", hint: "Can view and comment", icon: Eye }, { value: "editor" as const, label: "Editor", hint: "Can view and edit", icon: Pencil }];

function RoleMenu({ role, onChange, onRemove, label }: { role: Role; onChange: (role: Role) => void; onRemove?: () => void; label: string }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label={label} className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold hover:bg-hover">{role === "editor" ? "Editor" : "Viewer"}<ChevronDown size={15} aria-hidden /></DropdownMenu.Trigger>
      <DropdownMenu.Portal><DropdownMenu.Content className="menu w-58" align="end" sideOffset={4}>
        {ROLES.map(({ value, label, hint, icon: Icon }) => (
          <DropdownMenu.Item key={value} className={`menu-item ${role === value ? "bg-accent-soft" : ""}`} onSelect={() => onChange(value)}>
            <Icon size={18} className="text-accent" /><span><span className="block font-semibold">{label}</span><span className="block text-muted">{hint}</span></span>{role === value && <Check size={17} className="ml-auto text-accent" />}
          </DropdownMenu.Item>
        ))}
        {onRemove && <><DropdownMenu.Separator className="my-1 h-px bg-line" /><DropdownMenu.Item className="menu-item text-bad" onSelect={onRemove}><UserMinus size={17} />Remove access</DropdownMenu.Item></>}
      </DropdownMenu.Content></DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function SharePanel({ documentId, title, onChanged }: { documentId: string; title: string; onChanged: () => void }) {
  const { person, refresh } = useWorkspace();
  const path = `/api/documents/${documentId}/shares`;
  const [shares, setShares] = useState<Shares>();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("editor");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean }>();

  const load = useCallback(() => api<Shares>(path).then(setShares, (e) => setNotice({ text: messageOf(e), bad: true })), [path]);
  useEffect(() => { void load(); }, [load]);
  async function run(action: () => Promise<string>) {
    setBusy(true);
    setNotice(undefined);
    try { setNotice({ text: await action() }); onChanged(); await load(); void refresh(); }
    catch (e) { setNotice({ text: messageOf(e), bad: true }); }
    finally { setBusy(false); }
  }
  const can = (r: Role) => r === "editor" ? "edit" : "view";
  const invite = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const added = await sendJson<Member>(path, "POST", { email, role });
      setEmail("");
      return `${added.name} can now ${can(role)} this document.`;
    });
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.href); setNotice({ text: "Link copied. It only works for people listed here." }); }
    catch { setNotice({ text: "Copying was blocked. Copy the address from your browser.", bad: true }); }
  };
  const row = "flex items-center gap-3 py-2";
  return (
    <>
      <div className="flex items-center gap-3"><h2 className="min-w-0 flex-1 truncate text-lg font-bold">Share “{title}”</h2><Popover.Close className="icon-btn" aria-label="Close"><X size={18} /></Popover.Close></div>
      <p className="text-muted">Invite people to work on this document. They sign in to open it; no email is sent.</p>
      <form onSubmit={invite} className="mt-4">
        <div className="flex items-center rounded-xl border border-line pr-1 focus-within:border-accent">
          <Mail size={18} className="ml-3.5 shrink-0 text-muted" aria-hidden />
          <input type="email" required list="share-people" autoComplete="off" aria-label="Email" placeholder="Invite by email…" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted" />
          <datalist id="share-people">{shares?.available.map((p) => <option key={p.id} value={p.email}>{p.name}</option>)}</datalist>
          <RoleMenu role={role} onChange={setRole} label="Role for this invite" />
        </div>
        <div className="mt-3 flex gap-2"><button className="btn-primary" disabled={busy}>Give access</button><button type="button" className="btn" onClick={copy}><Link2 size={16} aria-hidden />Copy link</button></div>
      </form>
      <p role="status" className={`mt-3 empty:hidden ${notice?.bad ? "text-bad" : "text-good"}`}>{notice?.text}</p>
      <h3 className="mt-5 border-t border-line pt-4 font-bold">People with access{shares && ` (${shares.members.length + 1})`}</h3>
      <ul className="mt-1">
        <li className={row}><Avatar name={person.name} size={38} /><span className="min-w-0 flex-1"><span className="block font-semibold">You (Owner)</span><span className="block truncate text-muted">{person.email}</span></span><span className="rounded-full bg-accent-soft px-3 py-1 font-medium text-accent">Owner</span></li>
        {shares?.members.map((m) => (
          <li key={m.id} className={row}><Avatar name={m.name} size={38} /><span className="min-w-0 flex-1"><span className="block font-semibold">{m.name}</span><span className="block truncate text-muted">{m.email}</span></span>
            <RoleMenu role={m.role} label={`Role for ${m.name}`}
              onChange={(next) => run(async () => { await sendJson(`${path}/${m.id}`, "PATCH", { role: next }); return `${m.name} can now ${can(next)} this document.`; })}
              onRemove={() => run(async () => { await api(`${path}/${m.id}`, { method: "DELETE" }); return `${m.name} no longer has access.`; })} /></li>
        ))}
      </ul>
    </>
  );
}
