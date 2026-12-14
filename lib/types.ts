import type { JSONContent } from "@tiptap/core";

export type Role = "viewer" | "editor";
export type Access = "owner" | Role;
export type DocumentSummary = {
  id: string; title: string; ownerId: string; ownerName: string; access: Access;
  createdAt: string; updatedAt: string; updatedByName: string | null; revision: number;
  trashed: boolean; favorite: boolean; shared: boolean;
};
/** Paper and margins in inches. Null means pageless. */
export type PageSetup = {
  size: "letter" | "a4" | "legal"; landscape: boolean;
  margins: { top: number; right: number; bottom: number; left: number };
  header: string; footer: string; numbers: boolean;
};
export type FolioDocument = DocumentSummary & {
  content: JSONContent; page: PageSetup | null;
  /** Yjs history behind the content, base64. A new epoch means the history was replaced. */
  collabState: string | null; collabEpoch: number; liveKey: string;
};
export type Person = { id: string; name: string; email: string };
export type Member = Person & { role: Role };
export type Version = { id: string; title: string; revision: number; authorName: string | null; createdAt: string };
export type Comment = {
  id: string; parentId: string | null; authorId: string; authorName: string; body: string;
  quote: string | null; position: number | null; resolved: boolean; createdAt: string;
};
export type Live = { access: Access; revision: number; epoch: number; liveKey: string; page: PageSetup | null; people: { id: string; name: string }[]; comments: string };
