import "server-only";
import type { JSONContent } from "@tiptap/core";
import { idSchema } from "@/lib/validation";
import { validateContent } from "@/lib/editor-schema";
import type { DocumentSummary, FolioDocument } from "@/lib/types";
import { requireActor } from "./auth";
import { ApiError } from "./http";

const SUMMARY = "id, title, owner_id, updated_at, revision, owner:profiles!documents_owner_id_fkey(display_name)";
type Row = {
  id: string; title: string; owner_id: string; updated_at: string; revision: number;
  owner: { display_name: string }; content?: JSONContent;
};
const summary = (row: Row, actorId: string): DocumentSummary => ({
  id: row.id, title: row.title, ownerId: row.owner_id, ownerName: row.owner.display_name,
  access: row.owner_id === actorId ? "owner" : "viewer", updatedAt: row.updated_at, revision: row.revision,
});
const full = (row: Row, actorId: string): FolioDocument => ({ ...summary(row, actorId), content: row.content! });
const notFound = () => new ApiError(404, "not_found", "Document not found.");

export async function listDocuments() {
  const { db, person } = await requireActor();
  // RLS limits rows to owned or shared documents.
  const { data, error } = await db.from("documents").select(SUMMARY).order("updated_at", { ascending: false }).overrideTypes<Row[], { merge: false }>();
  if (error) throw error;
  return data.map((row) => summary(row, person.id));
}

/** 404 covers both missing and inaccessible, so a URL reveals nothing. */
export async function getDocument(id: string) {
  const { db, person } = await requireActor();
  if (!idSchema.safeParse(id).success) throw notFound();
  const { data, error } = await db.from("documents").select(`${SUMMARY}, content`).eq("id", id).maybeSingle().overrideTypes<Row, { merge: false }>();
  if (error) throw error;
  if (!data) throw notFound();
  return full(data, person.id);
}

export async function requireOwned(id: string) {
  const document = await getDocument(id);
  if (document.access !== "owner") throw new ApiError(403, "forbidden", "Only the owner can do that.");
  return document;
}

export async function createDocument(input: { title?: string; content?: JSONContent }) {
  const { db, person } = await requireActor();
  const { data, error } = await db.from("documents")
    .insert({ owner_id: person.id, ...(input.title && { title: input.title }), ...(input.content && { content: validateContent(input.content) }) })
    .select(`${SUMMARY}, content`).single().overrideTypes<Row, { merge: false }>();
  if (error) throw error;
  return full(data, person.id);
}

export async function updateDocument(id: string, input: { expectedRevision: number; title?: string; content?: unknown }) {
  const { db, person } = await requireActor();
  if (!idSchema.safeParse(id).success) throw notFound();
  const changes = {
    ...(input.title !== undefined && { title: input.title }),
    ...(input.content !== undefined && { content: validateContent(input.content) }),
  };
  // Atomic compare-and-update; the database trigger advances the revision.
  const { data, error } = await db.from("documents").update(changes)
    .eq("id", id).eq("owner_id", person.id).eq("revision", input.expectedRevision)
    .select(`${SUMMARY}, content`).maybeSingle().overrideTypes<Row, { merge: false }>();
  if (error) throw error;
  if (data) return full(data, person.id);
  await requireOwned(id);
  throw new ApiError(409, "stale_revision", "This document was changed somewhere else.");
}
