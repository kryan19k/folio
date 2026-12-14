import type { JSONContent } from "@tiptap/core";

export type Role = "viewer" | "editor";
export type Access = "owner" | Role;
export type DocumentSummary = {
  id: string; title: string; ownerId: string; ownerName: string; access: Access;
  createdAt: string; updatedAt: string; updatedByName: string | null; revision: number;
  trashed: boolean; favorite: boolean; shared: boolean;
};
export type FolioDocument = DocumentSummary & { content: JSONContent };
export type Person = { id: string; name: string; email: string };
export type Member = Person & { role: Role };
export type Version = { id: string; title: string; revision: number; authorName: string | null; createdAt: string };
export type Comment = {
  id: string; parentId: string | null; authorId: string; authorName: string; body: string;
  quote: string | null; position: number | null; resolved: boolean; createdAt: string;
};
export type Live = { revision: number; people: { id: string; name: string }[]; comments: string };
