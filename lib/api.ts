export class RequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try { response = await fetch(path, { cache: "no-store", ...init }); }
  catch { throw new RequestError(0, "Could not reach the server. Check your connection and try again."); }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new RequestError(response.status, body?.error?.message ?? "Something went wrong. Please try again.");
  return body as T;
}
export const sendJson = <T,>(path: string, method: string, body: unknown) =>
  api<T>(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export const messageOf = (error: unknown) => error instanceof Error ? error.message : "Something went wrong.";
