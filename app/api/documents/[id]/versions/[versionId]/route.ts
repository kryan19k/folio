import { getVersion, restoreVersion } from "@/lib/server/documents";
import { json, route } from "@/lib/server/http";
type Context = { params: Promise<{ id: string; versionId: string }> };
export const GET = route(async (_request, { params }: Context) => { const { id, versionId } = await params; return json(await getVersion(id, versionId)); });
/** Restores this version; the current state is kept in history first. */
export const POST = route(async (_request, { params }: Context) => { const { id, versionId } = await params; return json(await restoreVersion(id, versionId)); });
