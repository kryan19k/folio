// Who may listen and send on a document's live channel, and how saves carry the shared history.
import { afterAll, beforeAll, expect, it } from "vitest";
import { RealtimeClient } from "@supabase/realtime-js";
import * as Y from "yjs";
import { openHistory, readContent, toBase64 } from "@/lib/collab";
import { connect } from "../../scripts/db.mjs";
import { key, signIn, url, type User } from "./session";

let alice: User, bob: User, charlie: User, id: string;
const path = () => `/api/documents/${id}`;
const sockets: RealtimeClient[] = [];
const liveKey = async () => (await alice.call(`${path()}/live`, "POST")).body.liveKey as string;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function join(user: User | null, channelKey: string, isPrivate = true) {
  const token = user && (await user.db.auth.getSession()).data.session!.access_token;
  const socket = new RealtimeClient(`${url.replace(/^http/, "ws")}/realtime/v1`, { params: { apikey: key }, accessToken: async () => token });
  sockets.push(socket);
  await socket.setAuth();
  const heard: unknown[] = [];
  const channel = socket.channel(`doc:${channelKey}`, { config: { private: isPrivate, broadcast: { self: false } } });
  channel.on("broadcast", { event: "doc" }, ({ payload }) => heard.push(payload));
  const status = await new Promise<string>((resolve) => { channel.subscribe((s) => resolve(s)); setTimeout(() => resolve("TIMED_OUT"), 8000); });
  return { status, heard, send: (text: string) => channel.send({ type: "broadcast", event: "doc", payload: { text } }) };
}

beforeAll(async () => {
  [alice, bob, charlie] = await Promise.all(["Alice", "Bob", "Charlie"].map(signIn));
  id = (await alice.call("/api/documents", "POST", { title: `live test ${crypto.randomUUID()}` })).body.id;
  await alice.call(`${path()}/shares`, "POST", { email: "bob@example.com", role: "editor" });
});
afterAll(async () => {
  sockets.forEach((s) => void s.disconnect());
  const db = await connect();
  await db.query("delete from public.documents where id = $1", [id]);
  await db.end();
});

it("carries messages between members and to nobody else", async () => {
  const channel = await liveKey();
  const [a, b] = [await join(alice, channel), await join(bob, channel)];
  expect([a.status, b.status]).toEqual(["SUBSCRIBED", "SUBSCRIBED"]);
  const [c, signedOut, publicJoin] = [await join(charlie, channel), await join(null, channel), await join(charlie, channel, false)];
  expect(c.status).not.toBe("SUBSCRIBED");
  expect(signedOut.status).not.toBe("SUBSCRIBED");
  await a.send("hello");
  await publicJoin.send("intruder");
  await wait(1500);
  expect(b.heard).toEqual([{ text: "hello" }]);
  expect(a.heard).toEqual([]);
  expect([...c.heard, ...signedOut.heard, ...publicJoin.heard]).toEqual([]);
});
it("lets viewers listen but not send", async () => {
  await alice.call(`${path()}/shares/${bob.id}`, "PATCH", { role: "viewer" });
  const channel = await liveKey();
  const [a, b] = [await join(alice, channel), await join(bob, channel)];
  expect(b.status).toBe("SUBSCRIBED");
  expect((await bob.call(`${path()}/live`, "POST")).body.access).toBe("viewer"); // open editors turn read-only
  expect((await alice.call(`${path()}/live`, "POST")).body.access).toBe("owner");
  await b.send("not allowed");
  await a.send("news");
  await wait(1500);
  expect(b.heard).toEqual([{ text: "news" }]);
  expect(a.heard).toEqual([]);
});
it("moves everyone to a new channel when someone loses access", async () => {
  const before = await liveKey();
  await alice.call(`${path()}/shares/${bob.id}`, "DELETE");
  const after = await liveKey();
  expect(after).not.toBe(before);
  expect((await join(bob, after)).status).not.toBe("SUBSCRIBED");
  expect((await alice.call(path())).body.liveKey).toBe(after);
});
it("keeps the history with the text, and starts over when the text is replaced without it", async () => {
  const doc = (await alice.call(path())).body;
  const ydoc = openHistory(doc.content, doc.collabState);
  ((ydoc.getXmlFragment("content").get(0)) as Y.XmlElement).insert(0, [new Y.XmlText("Typed live")]);
  const state = toBase64(Y.encodeStateAsUpdate(ydoc));
  expect((await alice.call(path(), "PATCH", { expectedRevision: doc.revision, content: readContent(ydoc), collabState: state })).status).toBe(200);
  expect((await alice.call(path())).body).toMatchObject({ collabState: state, collabEpoch: doc.collabEpoch });
  const plain = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Replaced" }] }] };
  expect((await alice.call(path(), "PATCH", { expectedRevision: doc.revision + 1, content: plain })).status).toBe(200);
  expect((await alice.call(path())).body).toMatchObject({ collabState: null, collabEpoch: doc.collabEpoch + 1 });
});
it("stores a checked page setup, and only for people who can edit", async () => {
  const page = { size: "a4", landscape: true, margins: { top: 1, right: 1, bottom: 1, left: 1 }, header: "Plan", footer: "", numbers: true };
  expect((await alice.call(`${path()}/state`, "PATCH", { page })).status).toBe(200);
  expect((await alice.call(path())).body.page).toEqual(page);
  expect((await alice.call(`${path()}/state`, "PATCH", { page: { ...page, size: "giant" } })).status).toBe(400);
  await alice.call(`${path()}/shares`, "POST", { email: "bob@example.com", role: "viewer" });
  expect((await bob.call(`${path()}/state`, "PATCH", { page: null })).status).toBe(403);
  expect((await charlie.call(`${path()}/state`, "PATCH", { page: null })).status).toBe(404);
});
