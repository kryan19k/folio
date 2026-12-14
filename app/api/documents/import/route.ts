import { createDocument } from "@/lib/server/documents";
import { ApiError, json, readBytes, route } from "@/lib/server/http";
import { requireActor } from "@/lib/server/auth";
import { importText, MAX_IMPORT_BYTES } from "@/lib/import-text";

export const POST = route(async (request) => {
  await requireActor();
  const body = await readBytes(request, MAX_IMPORT_BYTES + 16 * 1024);
  let file: FormDataEntryValue | null;
  try {
    const form = await new Response(body, { headers: { "Content-Type": request.headers.get("content-type") ?? "" } }).formData();
    file = form.get("file");
  } catch {
    throw new ApiError(400, "invalid_request", "Upload one file.");
  }
  if (!(file instanceof File)) throw new ApiError(400, "invalid_request", "Choose a file to import.");
  // The upload is converted in memory and never stored.
  return json(await createDocument(importText(file.name, new Uint8Array(await file.arrayBuffer()))), 201);
});
