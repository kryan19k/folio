import { listVersions } from "@/lib/server/documents";
import { json, route } from "@/lib/server/http";
export const GET = route(async (_request, { params }: { params: Promise<{ id: string }> }) => json(await listVersions((await params).id)));
