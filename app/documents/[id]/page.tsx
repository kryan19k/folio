import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePageActor } from "@/lib/server/auth";
import { getDocument } from "@/lib/server/documents";
import { ApiError } from "@/lib/server/http";
import { DocumentLoader } from "@/components/editor/document-loader";

export const metadata: Metadata = { title: "Document" };

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { person } = await requirePageActor();
  const { id } = await params;
  try { await getDocument(id); }
  catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  // Content is fetched on mount so browser Back/Forward never revives a stale copy.
  return <DocumentLoader key={id} id={id} accountName={person.name} />;
}
