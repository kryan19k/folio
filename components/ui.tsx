"use client";
import { Dialog as RadixDialog } from "radix-ui";
import { X } from "lucide-react";

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.8} viewBox="0 0 40 32" aria-hidden>
      <path d="M6 12 24 3q12-4 12 5v8q0 4-5 6l-14 6Q4 33 3 24v-6q0-4 3-6z" fill="#4f46e5" />
      <path d="M6 12 24 3q12-4 12 5 0 4-5 6l-15 6Q4 24 3 18q0-4 3-6z" fill="#8b8cf8" />
    </svg>
  );
}

const HUES = ["#4338ca", "#0f766e", "#b45309", "#be185d", "#1d4ed8", "#7e22ce"];
export const avatarColor = (name: string) => HUES[[...name].reduce((n, c) => n + c.codePointAt(0)!, 0) % HUES.length];
export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  const hue = avatarColor(name);
  return <span title={name} role="img" aria-label={name} className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white" style={{ width: size, height: size, fontSize: size * 0.42, background: hue }}>{name[0]?.toUpperCase()}</span>;
}

export function Dialog({ title, description, onClose, wide, children }: { title: string; description?: string; onClose: () => void; wide?: boolean; children: React.ReactNode }) {
  return (
    <RadixDialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="no-print fixed inset-0 z-40 bg-black/45" />
        <RadixDialog.Content className={`dialog ${wide ? "max-w-3xl" : "max-w-md"}`} {...(description ? {} : { "aria-describedby": undefined })}>
          <div className="flex items-center justify-between gap-4">
            <RadixDialog.Title className="text-lg font-bold">{title}</RadixDialog.Title>
            <RadixDialog.Close className="icon-btn" aria-label="Close"><X size={18} /></RadixDialog.Close>
          </div>
          {description && <RadixDialog.Description className="mt-1 text-sm text-muted">{description}</RadixDialog.Description>}
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

export function timeAgo(iso: string) {
  const seconds = (Date.now() - Date.parse(iso)) / 1000;
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 7 * 86_400) return `${Math.floor(seconds / 86_400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
