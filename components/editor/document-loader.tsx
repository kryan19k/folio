"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, messageOf } from "@/lib/api";
import type { FolioDocument } from "@/lib/types";
import Loading from "@/app/documents/loading";
import { DocumentEditor } from "./document-editor";

export function DocumentLoader({ id }: { id: string }) {
  const [document, setDocument] = useState<FolioDocument>();
  const [error, setError] = useState("");
  const reload = useCallback(() => api<FolioDocument>(`/api/documents/${id}`).then(setDocument, (e) => setError(messageOf(e))), [id]);
  useEffect(() => {
    let current = true;
    api<FolioDocument>(`/api/documents/${id}`).then(
      (d) => { if (current) setDocument(d); },
      (e) => { if (current) setError(messageOf(e)); },
    );
    return () => { current = false; };
  }, [id]);
  if (error) return (
    <main className="mx-auto max-w-md p-8 pt-24 text-center">
      <h1 className="text-xl font-semibold">This document could not load</h1>
      <p role="alert" className="mt-2 text-sm text-muted">{error}</p>
      <div className="mt-5 flex justify-center gap-2">
        <Link className="btn" href="/documents">Back to documents</Link>
        <button className="btn-primary" onClick={() => location.reload()}>Try again</button>
      </div>
    </main>
  );
  return document ? <DocumentEditor key={document.collabEpoch} document={document} reload={reload} /> : <Loading />;
}
