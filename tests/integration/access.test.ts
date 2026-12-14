// Runs against a live app and its real database:
//   npm run build && npm start, then npm run test:integration
// Set TEST_BASE_URL to target a deployment. Creates its own documents and removes them.
import { afterAll, beforeAll, expect, it } from "vitest";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import demo from "@/lib/demo-accounts.json";
import { connect } from "../../scripts/db.mjs";

process.loadEnvFile(".env.local");
const base = process.env.TEST_BASE_URL ?? "http://localhost:3000";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
type User = { db: SupabaseClient; id: string; call: (path: string, method?: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; body: any }> }; // eslint-disable-line @typescript-eslint/no-explicit-any

async function signIn(name: string): Promise<User> {
  const jar = new Map<string, string>();
  const account = demo.accounts.find((a) => a.name === name)!;
  const db = createServerClient(url, key, { cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (list) => list.forEach(({ name, value }) => jar.set(name, value)),
  } }) as unknown as SupabaseClient;
  const { data, error } = await db.auth.signInWithPassword({ email: account.email, password: demo.password });
  if (error) throw error;
  return { db, id: data.user.id, call: caller(() => [...jar].map(([k, v]) => `${k}=${v}`).join("; ")) };
}
const caller = (cookie: () => string): User["call"] => async (path, method = "GET", body, headers) => {
  const response = await fetch(base + path, {
    method, redirect: "manual", body: body === undefined ? undefined : body instanceof FormData || body instanceof Blob ? body : JSON.stringify(body),
    headers: { cookie: cookie(), origin: base, ...headers },
  });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const anonymous = caller(() => "");
const created: string[] = [];
let alice: User, bob: User, charlie: User, id: string;
const path = () => `/api/documents/${id}`;
const listed = async (u: User) => (await u.call("/api/documents")).body.documents.some((d: { id: string }) => d.id === id);
const content = { type: "doc", content: [{ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Hi", marks: [{ type: "bold" }] }] }] };

beforeAll(async () => {
  [alice, bob, charlie] = await Promise.all(["Alice", "Bob", "Charlie"].map(signIn));
  const doc = await alice.call("/api/documents", "POST", { title: `test ${crypto.randomUUID()}` });
  expect(doc.status).toBe(201);
  created.push(id = doc.body.id);
});
afterAll(async () => {
  const db = await connect();
  await db.query("delete from public.documents where id = any($1)", [created]);
  await db.end();
});

it("I01 persists edits and advances the revision by one", async () => {
  const saved = await alice.call(path(), "PATCH", { expectedRevision: 0, title: "Renamed", content });
  expect(saved).toMatchObject({ status: 200, body: { revision: 1 } });
  expect((await alice.call(path())).body).toMatchObject({ title: "Renamed", content, revision: 1, access: "owner" });
});
it("I06 rejects a stale revision and keeps the newer content", async () => {
  expect((await alice.call(path(), "PATCH", { expectedRevision: 0, title: "Stale" })).status).toBe(409);
  expect((await alice.call(path())).body.title).toBe("Renamed");
});
it("lets only one of two simultaneous saves win", async () => {
  const results = await Promise.all(["Race A", "Race B"].map((title) => alice.call(path(), "PATCH", { expectedRevision: 1, title })));
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
});
it("I02 denies Bob before sharing", async () => {
  expect((await bob.call(path())).status).toBe(404);
  expect((await bob.call(path(), "PATCH", { expectedRevision: 2, title: "x" })).status).toBe(404);
  expect(await listed(bob)).toBe(false);
});
it("I10 handles self, unknown and duplicate shares", async () => {
  expect((await alice.call(`${path()}/shares`, "POST", { email: "alice@example.com" })).status).toBe(400);
  expect((await alice.call(`${path()}/shares`, "POST", { email: "nobody@example.com" })).status).toBe(400);
  for (let i = 0; i < 2; i++) expect((await alice.call(`${path()}/shares`, "POST", { email: " BOB@example.com" })).status).toBe(201);
  expect((await alice.call(`${path()}/shares`)).body.members).toHaveLength(1);
});
it("I03 gives Bob read access", async () => {
  expect((await bob.call(path())).body).toMatchObject({ access: "viewer", ownerName: "Alice" });
  expect(await listed(bob)).toBe(true);
});
it("I04 stops Bob editing, sharing or revoking", async () => {
  expect((await bob.call(path(), "PATCH", { expectedRevision: 2, title: "x" })).status).toBe(403);
  expect((await bob.call(`${path()}/shares`)).status).toBe(403);
  expect((await bob.call(`${path()}/shares`, "POST", { email: "charlie@example.com" })).status).toBe(403);
  expect((await bob.call(`${path()}/shares/${bob.id}`, "DELETE")).status).toBe(403);
  expect((await alice.call(path())).body.revision).toBe(2);
});
it("I05 denies Charlie even with the URL", async () => {
  expect((await charlie.call(path())).status).toBe(404);
  expect(await listed(charlie)).toBe(false);
  expect((await charlie.call("/api/documents/not-a-uuid")).status).toBe(404);
});
it("I07 denies signed-out requests", async () => {
  expect((await anonymous(path())).status).toBe(401);
  expect((await anonymous("/api/documents")).status).toBe(401);
  expect((await anonymous(path(), "PATCH", { expectedRevision: 2, title: "x" })).status).toBe(401);
  expect((await anonymous(`/documents/${id}`)).status).toBe(307);
});
it("rejects writes from another origin", async () => {
  expect((await alice.call(path(), "PATCH", { expectedRevision: 2, title: "x" }, { origin: "https://evil.example" })).status).toBe(403);
});
it("I09 row-level security holds for direct database API calls", async () => {
  const anon = createClient(url, key);
  expect((await anon.from("documents").select("id")).error).toBeTruthy();
  expect((await charlie.db.from("documents").select("id").eq("id", id)).data).toEqual([]);
  expect((await charlie.db.from("document_shares").select("user_id").eq("document_id", id)).data).toEqual([]);
  expect((await charlie.db.from("document_shares").insert({ document_id: id, user_id: charlie.id, role: "viewer" })).error).toBeTruthy();
  expect((await bob.db.from("documents").select("id").eq("id", id)).data).toHaveLength(1);
  expect((await bob.db.from("documents").update({ title: "x" }).eq("id", id).select("id")).data).toEqual([]);
  expect((await bob.db.from("document_shares").insert({ document_id: id, user_id: charlie.id, role: "viewer" })).error).toBeTruthy();
  await bob.db.from("document_shares").delete().eq("document_id", id);
  expect((await bob.call(path())).status).toBe(200);
  expect((await bob.db.from("documents").insert({ owner_id: alice.id, title: "forged" })).error).toBeTruthy();
  expect((await alice.db.from("documents").update({ owner_id: bob.id }).eq("id", id)).error).toBeTruthy();
  expect((await alice.db.from("documents").update({ revision: 99 }).eq("id", id)).error).toBeTruthy();
});
it("I08 revoking removes Bob's access", async () => {
  expect((await alice.call(`${path()}/shares/${bob.id}`, "DELETE")).status).toBe(204);
  expect((await bob.call(path())).status).toBe(404);
  expect(await listed(bob)).toBe(false);
});
it("U02 imports valid text and rejects bad uploads", async () => {
  const upload = (name: string, data: BlobPart) => { const f = new FormData(); f.set("file", new File([data], name)); return alice.call("/api/documents/import", "POST", f); };
  const good = await upload("notes.txt", "Line one\n\n<b>two</b>");
  expect(good).toMatchObject({ status: 201, body: { title: "notes", access: "owner" } });
  created.push(good.body.id);
  expect((await upload("a.pdf", "x")).status).toBe(415);
  expect((await upload("a.txt", " ")).status).toBe(400);
  expect((await upload("a.txt", "a".repeat(600 * 1024))).status).toBe(413);
  expect((await upload("a.txt", "a\n".repeat(30_000))).status).toBe(400);
});
it("lets an editor edit but not share or trash", async () => {
  expect((await alice.call(`${path()}/shares`, "POST", { email: "bob@example.com", role: "editor" })).status).toBe(201);
  const { revision } = (await bob.call(path())).body;
  expect((await bob.call(path(), "PATCH", { expectedRevision: revision, title: "Bob was here" })).status).toBe(200);
  expect((await alice.call(path())).body).toMatchObject({ title: "Bob was here", updatedByName: "Bob" });
  expect((await bob.call(`${path()}/shares`, "POST", { email: "charlie@example.com" })).status).toBe(403);
  expect((await bob.call(`${path()}/state`, "PATCH", { trashed: true })).status).toBe(403);
  expect((await bob.db.from("documents").update({ trashed_at: new Date().toISOString() }).eq("id", id)).error).toBeTruthy();
  expect((await bob.call(path(), "DELETE")).status).toBeGreaterThanOrEqual(400);
});
it("keeps versions and restores one", async () => {
  const before = (await alice.call(path())).body;
  const versions = (await bob.call(`${path()}/versions`)).body;
  expect(versions.length).toBeGreaterThan(0);
  expect((await bob.call(`${path()}/versions/${versions[0].id}`, "POST")).status).toBeLessThan(300);
  const after = (await alice.call(path())).body;
  expect(after).toMatchObject({ title: versions[0].title });
  expect(after.revision).toBeGreaterThan(before.revision);
  expect((await charlie.call(`${path()}/versions`)).status).toBe(404);
});
it("lets a viewer comment but not edit", async () => {
  expect((await alice.call(`${path()}/shares/${bob.id}`, "PATCH", { role: "viewer" })).status).toBeLessThan(300);
  const comment = await bob.call(`${path()}/comments`, "POST", { body: "Nice", quote: "Hi", position: 1 });
  expect(comment.status).toBe(201);
  const listed = (await alice.call(`${path()}/comments`)).body;
  expect(listed).toMatchObject([{ authorName: "Bob", body: "Nice", resolved: false }]);
  expect((await charlie.call(`${path()}/comments`, "POST", { body: "x" })).status).toBe(404);
  expect((await alice.call(`${path()}/comments/${listed[0].id}`, "PATCH", { resolved: true })).status).toBeLessThan(300);
  const { revision } = (await bob.call(path())).body;
  expect((await bob.call(path(), "PATCH", { expectedRevision: revision, title: "x" })).status).toBe(403);
  expect((await bob.call(`${path()}/versions/${crypto.randomUUID()}`, "POST")).status).toBeGreaterThanOrEqual(400);
});
it("serves images only to people with access", async () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const added = await alice.call(`${path()}/images`, "POST", new Blob([png], { type: "image/png" }));
  expect(added.status).toBe(201);
  expect((await bob.call(added.body.src)).status).toBe(200);
  expect((await charlie.call(added.body.src)).status).toBe(404);
  expect((await bob.call(`${path()}/images`, "POST", new Blob([png], { type: "image/png" }))).status).toBe(403);
  expect((await alice.call(`${path()}/images`, "POST", new Blob(["<svg/>"], { type: "image/svg+xml" }))).status).toBe(415);
});
it("gives a copy its own images", async () => {
  const { src } = (await alice.call(`${path()}/images`, "POST", new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64")], { type: "image/png" }))).body;
  const copy = await alice.call("/api/documents", "POST", { title: "copy", content: { type: "doc", content: [{ type: "image", attrs: { src } }, { type: "paragraph" }] } });
  created.push(copy.body.id);
  const copied = copy.body.content.content[0].attrs.src;
  expect(copied).toContain(copy.body.id);
  expect((await alice.call(copied)).status).toBe(200);
});
it("shows who is here, to members only", async () => {
  await bob.call(`${path()}/live`, "POST");
  expect((await alice.call(`${path()}/live`, "POST")).body.people.map((p: { name: string }) => p.name)).toContain("Bob");
  expect((await charlie.call(`${path()}/live`, "POST")).status).toBe(404);
});
it("keeps the new tables private from direct database calls", async () => {
  for (const table of ["document_versions", "document_comments", "document_images", "document_presence"])
    expect((await charlie.db.from(table).select("*").eq("document_id", id)).data ?? []).toEqual([]);
  expect((await charlie.db.from("document_comments").insert({ document_id: id, author_id: charlie.id, body: "x" })).error).toBeTruthy();
  expect((await bob.db.from("document_comments").insert({ document_id: id, author_id: alice.id, body: "forged" })).error).toBeTruthy();
});
it("favorites are personal; trash hides a document until restored", async () => {
  expect((await bob.call(`${path()}/state`, "PATCH", { favorite: true })).status).toBeLessThan(300);
  expect((await alice.call("/api/documents")).body.documents.find((d: { id: string }) => d.id === id).favorite).toBe(false);
  expect((await alice.call(path(), "DELETE")).status).toBeGreaterThanOrEqual(400); // not in the trash yet
  expect((await alice.call(`${path()}/state`, "PATCH", { trashed: true })).status).toBeLessThan(300);
  expect((await bob.call(path())).status).toBe(404);
  expect((await alice.call(`${path()}/state`, "PATCH", { trashed: false })).status).toBeLessThan(300);
  expect((await bob.call(path())).status).toBe(200);
});
it("copies a document and deletes the copy for good", async () => {
  const copy = await alice.call(`${path()}/duplicate`, "POST");
  expect(copy.status).toBe(201);
  created.push(copy.body.id);
  await alice.call(`/api/documents/${copy.body.id}/state`, "PATCH", { trashed: true });
  expect((await alice.call(`/api/documents/${copy.body.id}`, "DELETE")).status).toBe(204);
  expect((await alice.call(`/api/documents/${copy.body.id}`)).status).toBe(404);
});
it("rejects malformed bodies", async () => {
  expect((await alice.call(path(), "PATCH", { expectedRevision: 2 })).status).toBe(400);
  expect((await alice.call(path(), "PATCH", { expectedRevision: 2, content: { type: "doc", content: [{ type: "iframe" }] } })).status).toBe(400);
});
