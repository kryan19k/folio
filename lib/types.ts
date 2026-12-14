import type { JSONContent } from "@tiptap/core";

export type Access = "owner" | "viewer";
export type DocumentSummary = {
  id: string; title: string; ownerId: string; ownerName: string;
  access: Access; updatedAt: string; revision: number;
};
export type FolioDocument = DocumentSummary & { content: JSONContent };
export type Person = { id: string; name: string; email: string };
