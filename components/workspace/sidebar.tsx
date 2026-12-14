"use client";
import { useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { ChevronDown, Clock, FileText, Home, LogOut, Monitor, Moon, Plus, Settings, Star, Sun, Trash2, Upload, Users, type LucideIcon } from "lucide-react";
import { signOut } from "@/app/actions";
import { Avatar, Dialog, Logo } from "@/components/ui";
import { useWorkspace, type Theme, type View } from "./workspace";

const NAV: { view: View; label: string; icon: LucideIcon }[] = [
  { view: "home", label: "Home", icon: Home }, { view: "all", label: "My Documents", icon: FileText }, { view: "shared", label: "Shared with Me", icon: Users },
  { view: "recent", label: "Recent", icon: Clock }, { view: "favorites", label: "Favorites", icon: Star }, { view: "trash", label: "Trash", icon: Trash2 },
];
const THEMES: { value: Theme; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light", icon: Sun }, { value: "dark", label: "Dark", icon: Moon }, { value: "system", label: "System", icon: Monitor },
];

export function Sidebar() {
  const { person, view, setView, go, create, importFile, busy, menuOpen, setMenuOpen, setListOpen, guardRef, theme, setTheme } = useWorkspace();
  const pathname = usePathname();
  const file = useRef<HTMLInputElement>(null);
  const [settings, setSettings] = useState(false);
  const leave = async () => { if (!guardRef.current || await guardRef.current()) await signOut(); };

  const select = (next: View) => {
    setView(next);
    setListOpen(true);
    setMenuOpen(false);
    // On a desktop the open document stays put while its list changes beside it.
    if (next === "home" || (pathname !== "/documents" && !window.matchMedia("(min-width: 64rem)").matches)) void go("/documents");
  };
  const active = view === "owned" ? "all" : view === "home" && pathname !== "/documents" ? "all" : view;

  return (
    <>
      {menuOpen && <button aria-label="Close menu" className="no-print fixed inset-0 z-30 bg-black/45 xl:hidden" onClick={() => setMenuOpen(false)} />}
      <aside className={`no-print w-66 shrink-0 flex-col overflow-y-auto border-r border-line bg-canvas p-4 max-xl:fixed max-xl:inset-y-0 max-xl:left-0 max-xl:z-40 max-xl:shadow-2xl xl:flex ${menuOpen ? "flex" : "hidden"}`}>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 hover:bg-hover">
            <Logo /><span className="text-2xl font-bold tracking-tight text-accent">Folio</span><ChevronDown size={18} className="ml-auto" aria-hidden /><span className="sr-only">Account menu</span>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal><DropdownMenu.Content className="menu w-58" sideOffset={6} align="start">
            <div className="flex items-center gap-2.5 p-2.5"><Avatar name={person.name} /><span className="min-w-0"><span className="block font-semibold">{person.name}</span><span className="block truncate text-muted">{person.email}</span></span></div>
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <DropdownMenu.Item className="menu-item" onSelect={() => setSettings(true)}><Settings size={16} />Settings</DropdownMenu.Item>
            <DropdownMenu.Item className="menu-item" onSelect={() => void leave()}><LogOut size={16} />Sign out</DropdownMenu.Item>
          </DropdownMenu.Content></DropdownMenu.Portal>
        </DropdownMenu.Root>
        <button className="btn-primary mt-5 h-11 justify-start gap-3.5 text-base" disabled={!!busy} onClick={() => create({})}><Plus size={20} aria-hidden />{busy === "create" ? "Creating…" : "New Document"}</button>
        <nav aria-label="Library" className="mt-4 space-y-1 border-b border-line pb-5">
          {NAV.map(({ view: v, label, icon: Icon }) => (
            <button key={v} onClick={() => select(v)} aria-current={active === v ? "page" : undefined}
              className={`flex w-full items-center gap-3.5 rounded-lg px-4 py-2.5 text-left text-[15px] font-medium ${active === v ? "bg-accent-soft text-accent" : "hover:bg-hover"}`}>
              <Icon size={19} aria-hidden />{label}
            </button>
          ))}
        </nav>
        <button onClick={() => setSettings(true)} className="mt-4 flex items-center gap-3.5 rounded-lg px-4 py-2.5 text-left text-[15px] font-medium hover:bg-hover"><Settings size={19} aria-hidden />Settings</button>

        <div className="mt-auto pt-6">
          <div className="overflow-hidden rounded-2xl border border-line bg-accent-soft">
            <svg viewBox="0 0 240 48" className="block w-full" aria-hidden><path d="M0 40Q60 0 120 14T240 0V48H0z" fill="#6366f1" opacity=".22" /><path d="M110 8q60 40 130 14V0H150z" fill="#6366f1" opacity=".32" /></svg>
            <div className="p-4 pt-2">
              <h2 className="font-bold">Import or upload files</h2>
              <p className="mt-1 text-sm text-muted">Word, Markdown, HTML or text.</p>
              <button className="btn mt-3 w-full text-accent" disabled={!!busy} onClick={() => file.current?.click()}><Upload size={16} aria-hidden />{busy === "import" ? "Importing…" : "Upload a file"}</button>
              <input ref={file} type="file" accept=".docx,.md,.txt,.html,.htm" hidden aria-label="Import file"
                onChange={(e) => { const chosen = e.target.files?.[0]; e.target.value = ""; if (chosen) void importFile(chosen); }} />
            </div>
          </div>
        </div>
      </aside>
      {settings && (
        <Dialog title="Settings" onClose={() => setSettings(false)}>
          <fieldset className="mt-4">
            <legend className="text-sm font-semibold">Appearance</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {THEMES.map(({ value, label, icon: Icon }) => (
                <button key={value} aria-pressed={theme === value} onClick={() => setTheme(value)} className={`flex flex-col items-center gap-2 rounded-xl border p-4 text-sm font-medium ${theme === value ? "border-accent bg-accent-soft text-accent" : "border-line hover:bg-hover"}`}><Icon size={20} aria-hidden />{label}</button>
              ))}
            </div>
          </fieldset>
          <div className="mt-6 flex items-center gap-3 border-t border-line pt-5 text-sm">
            <Avatar name={person.name} /><span className="min-w-0 flex-1"><span className="block font-semibold">{person.name}</span><span className="block truncate text-muted">{person.email}</span></span>
            <button className="btn" onClick={() => void leave()}>Sign out</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
