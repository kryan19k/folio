import "server-only";
import { ZodError } from "zod";
import { ContentError } from "@/lib/editor-schema";
import { ImportError } from "@/lib/import-text";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

const headers = { "Cache-Control": "private, no-store" };
export const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
export const noContent = () => new Response(null, { status: 204, headers });
const failure = (status: number, code: string, message: string) => json({ error: { code, message } }, status);

export function route<A extends unknown[]>(handler: (request: Request, ...args: A) => Promise<Response>) {
  return async (request: Request, ...args: A) => {
    try {
      if (request.method !== "GET") assertOrigin(request);
      return await handler(request, ...args);
    } catch (error) {
      if (error instanceof ApiError) return failure(error.status, error.code, error.message);
      if (error instanceof ImportError) return failure(error.status, "invalid_file", error.message);
      if (error instanceof ContentError) return failure(400, "invalid_content", error.message);
      if (error instanceof ZodError) return failure(400, "invalid_request", error.issues[0]?.message ?? "Invalid request.");
      console.error("Unhandled API error", error);
      return failure(500, "internal", "Something went wrong. Please try again.");
    }
  };
}

// Cookie-authenticated writes must come from this app's own pages.
function assertOrigin(request: Request) {
  const { APP_ORIGIN, VERCEL_URL, VERCEL_BRANCH_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  const allowed = [APP_ORIGIN?.replace(/\/$/, ""), ...[VERCEL_URL, VERCEL_BRANCH_URL, VERCEL_PROJECT_PRODUCTION_URL].map((h) => h && `https://${h}`)];
  const origin = request.headers.get("origin");
  if (!origin || !allowed.includes(origin)) throw new ApiError(403, "bad_origin", "Request origin not allowed.");
}

/** Reads the body, stopping as soon as it passes the limit. */
export async function readBytes(request: Request, limit: number) {
  const tooLarge = () => new ApiError(413, "too_large", "That is too large to send.");
  if (Number(request.headers.get("content-length")) > limit) throw tooLarge();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
      if ((size += chunk.byteLength) > limit) throw tooLarge();
      chunks.push(chunk);
    }
  }
  return Buffer.concat(chunks);
}

export async function readJson(request: Request, limit = 16 * 1024): Promise<unknown> {
  const bytes = await readBytes(request, limit);
  try { return JSON.parse(bytes.toString("utf8")); }
  catch { throw new ApiError(400, "invalid_json", "The request is not valid JSON."); }
}
