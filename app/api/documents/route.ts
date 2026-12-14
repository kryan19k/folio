import { createDocument, listDocuments } from "@/lib/server/documents";
import { json, readJson, route } from "@/lib/server/http";
import { requireActor } from "@/lib/server/auth";
import { MAX_CONTENT_BYTES } from "@/lib/editor-schema";
import { createSchema } from "@/lib/validation";

export const GET = route(async () => json({ documents: await listDocuments() }));
export const POST = route(async (request) => {
  await requireActor();
  return json(await createDocument(createSchema.parse(await readJson(request, MAX_CONTENT_BYTES + 16 * 1024))), 201);
});
