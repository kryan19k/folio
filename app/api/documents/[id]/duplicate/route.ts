import { duplicateDocument } from "@/lib/server/documents";
import { json, route } from "@/lib/server/http";
export const POST = route(async (_request, { params }: { params: Promise<{ id: string }> }) => json(await duplicateDocument((await params).id), 201));
