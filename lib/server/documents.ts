import "server-only";
import type { JSONContent } from "@tiptap/core";
import { idSchema } from "@/lib/validation";
import { validateContent } from "@/lib/editor-schema";
import type { Access, DocumentSummary, FolioDocument, PageSetup, Role, Version } from "@/lib/types";
import { requireActor } from "./auth";
import { ApiError } from "./http";

const SUMMARY = `id, title, owner_id, created_at, updated_at, revision, trashed_at,
  owner:profiles!documents_owner_id_fkey(display_name), editor:profiles!documents_updated_by_fkey(display_name),
  document_shares(user_id, role), document_favorites(user_id)`;
const FULL = `${SUMMARY}, content, page, collab_state, collab_epoch, live_key`;
type Named = { display_name: string };
type Row = {
  id: string; title: string; owner_id: string; created_at: string; updated_at: string; revision: number; trashed_at: string | null;
  owner: Named; editor: Named | null; document_shares: { user_id: string; role: Role }[]; document_favorites: unknown[];
};
type FullRow = Row & { content: JSONContent; page: PageSetup | null; collab_state: string | null; collab_epoch: number; live_key: string };
export const accessOf = (row: Pick<Row, "owner_id" | "document_shares">, actorId: string): Access =>
  row.owner_id === actorId ? "owner" : row.document_shares.find((s) => s.user_id === actorId)?.role ?? "viewer";
const summary = (row: Row, actorId: string): DocumentSummary => ({
  id: row.id, title: row.title, ownerId: row.owner_id, ownerName: row.owner.display_name,
  access: accessOf(row, actorId),
  createdAt: row.created_at, updatedAt: row.updated_at, updatedByName: row.editor?.display_name ?? null, revision: row.revision,
  trashed: !!row.trashed_at, favorite: row.document_favorites.length > 0, shared: row.document_shares.length > 0,
});
const full = (row: FullRow, actorId: string): FolioDocument => ({
  ...summary(row, actorId), content: row.content, page: row.page, collabState: row.collab_state, collabEpoch: row.collab_epoch, liveKey: row.live_key,
});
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
  const { data, error } = await db.from("documents").select(FULL).eq("id", id).maybeSingle().overrideTypes<FullRow, { merge: false }>();
  if (error) throw error;
  if (!data) throw notFound();
  return full(data, person.id);
}

/** Checks access without loading content. */
export async function requireAccess(id: string, ...allowed: Access[]) {
  const { db, person } = await requireActor();
  if (!idSchema.safeParse(id).success) throw notFound();
  const { data, error } = await db.from("documents").select(SUMMARY).eq("id", id).maybeSingle().overrideTypes<Row, { merge: false }>();
  if (error) throw error;
  if (!data) throw notFound();
  const document = summary(data, person.id);
  if (allowed.length && !allowed.includes(document.access)) {
    throw new ApiError(403, "forbidden", allowed.includes("editor") ? "You can only view this document." : "Only the owner can do that.");
  }
  return document;
}

export async function createDocument(input: { title?: string; content?: unknown }) {
  const { db, person } = await requireActor();
  const { data, error } = await db.from("documents")
    .insert({ owner_id: person.id, ...(input.title && { title: input.title }), ...(input.content !== undefined && { content: validateContent(input.content) }) })
    .select(FULL).single().overrideTypes<FullRow, { merge: false }>();
  if (error) throw error;
  return copyImages(full(data, person.id));
}

export async function updateDocument(id: string, input: { expectedRevision: number; title?: string; content?: unknown; collabState?: string }) {
  const { db, person } = await requireActor();
  if (!idSchema.safeParse(id).success) throw notFound();
  const changes = {
    ...(input.title !== undefined && { title: input.title }),
    ...(input.content !== undefined && { content: validateContent(input.content), ...(input.collabState && { collab_state: input.collabState }) }),
  };
  // Atomic compare-and-update; RLS admits owners and editors, the trigger advances the revision.
  const { data, error } = await db.from("documents").update(changes)
    .eq("id", id).eq("revision", input.expectedRevision).is("trashed_at", null)
    .select(SUMMARY).maybeSingle().overrideTypes<Row, { merge: false }>();
  if (error) throw error;
  if (data) return summary(data, person.id);
  const current = await requireAccess(id, "owner", "editor");
  if (current.trashed) throw new ApiError(403, "trashed", "Restore this document from the trash to edit it.");
  throw new ApiError(409, "stale_revision", "Someone else changed the same part of this document.");
}

export async function setDocumentState(id: string, input: { favorite?: boolean; trashed?: boolean; page?: PageSetup | null }) {
  await requireAccess(id, ...(input.trashed !== undefined ? ["owner" as const] : input.page !== undefined ? ["owner" as const, "editor" as const] : []));
  const { db } = await requireActor();
  if (input.page !== undefined) {
    const { error } = await db.from("documents").update({ page: input.page }).eq("id", id);
    if (error) throw error;
  }
  if (input.trashed !== undefined) {
    const { error } = await db.from("documents").update({ trashed_at: input.trashed ? new Date().toISOString() : null }).eq("id", id);
    if (error) throw error;
  }
  if (input.favorite !== undefined) {
    const { error } = input.favorite
      ? await db.from("document_favorites").upsert({ document_id: id }, { onConflict: "user_id,document_id", ignoreDuplicates: true })
      : await db.from("document_favorites").delete().eq("document_id", id);
    if (error) throw error;
  }
  return requireAccess(id);
}

export async function deleteDocument(id: string) {
  const document = await requireAccess(id, "owner");
  if (!document.trashed) throw new ApiError(400, "not_trashed", "Move the document to the trash first.");
  const { db } = await requireActor();
  const { error } = await db.from("documents").delete().eq("id", id);
  if (error) throw error;
}

export async function duplicateDocument(id: string) {
  const source = await getDocument(id);
  const copy = await createDocument({ title: `Copy of ${source.title}`.slice(0, 120).toWellFormed(), content: source.content });
  return source.page ? setDocumentState(copy.id, { page: source.page }) : copy;
}

/** Images belong to one document, so content copied from another one gets its own. Row-level security decides what may be read. */
async function copyImages(created: FolioDocument): Promise<FolioDocument> {
  let json = JSON.stringify(created.content);
  const sources = new Set(json.match(/\/api\/documents\/[0-9a-f-]{36}\/images\/[0-9a-f-]{36}/g));
  if (!sources.size) return created;
  for (const src of sources) {
    const [, , , from, , imageId] = src.split("/");
    const image = await getImage(from, imageId).catch(() => null);
    if (image) json = json.replaceAll(src, await addImage(created.id, image.mime, image.data));
  }
  const content = JSON.parse(json);
  return { ...created, ...await updateDocument(created.id, { expectedRevision: created.revision, content }), content };
}

const MAX_IMAGES = 60;
export async function addImage(documentId: string, mime: string, base64: string) {
  await requireAccess(documentId, "owner", "editor");
  const { db } = await requireActor();
  const { count, error: countError } = await db.from("document_images").select("id", { count: "exact", head: true }).eq("document_id", documentId);
  if (countError) throw countError;
  if ((count ?? 0) >= MAX_IMAGES) throw new ApiError(400, "too_many_images", `A document can hold ${MAX_IMAGES} images.`);
  const { data, error } = await db.from("document_images").insert({ document_id: documentId, mime, data: base64 }).select("id").single();
  if (error) throw error;
  return `/api/documents/${documentId}/images/${data.id}`;
}

export async function getImage(documentId: string, imageId: string) {
  const { db } = await requireActor();
  if (!idSchema.safeParse(documentId).success || !idSchema.safeParse(imageId).success) throw notFound();
  const { data, error } = await db.from("document_images").select("mime, data").eq("id", imageId).eq("document_id", documentId).maybeSingle();
  if (error) throw error;
  if (!data) throw notFound();
  return data;
}

export async function listVersions(id: string): Promise<Version[]> {
  await requireAccess(id, "owner", "editor");
  const { db } = await requireActor();
  const { data, error } = await db.from("document_versions").select("id, title, revision, created_at, author:profiles(display_name)")
    .eq("document_id", id).order("created_at", { ascending: false }).overrideTypes<{ id: string; title: string; revision: number; created_at: string; author: Named | null }[], { merge: false }>();
  if (error) throw error;
  return data.map((v) => ({ id: v.id, title: v.title, revision: v.revision, createdAt: v.created_at, authorName: v.author?.display_name ?? null }));
}

export async function getVersion(id: string, versionId: string) {
  await requireAccess(id, "owner", "editor");
  const { db } = await requireActor();
  if (!idSchema.safeParse(versionId).success) throw notFound();
  const { data, error } = await db.from("document_versions").select("title, content").eq("document_id", id).eq("id", versionId).maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError(404, "not_found", "That version no longer exists.");
  return data as { title: string; content: JSONContent };
}

export async function restoreVersion(id: string, versionId: string) {
  const version = await getVersion(id, versionId);
  const { db } = await requireActor();
  const { error } = await db.rpc("snapshot_document", { doc_id: id });
  if (error) throw error;
  const current = await requireAccess(id, "owner", "editor");
  return updateDocument(id, { expectedRevision: current.revision, title: version.title, content: version.content });
}
