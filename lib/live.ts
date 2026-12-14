import { RealtimeClient, type RealtimeChannel } from "@supabase/realtime-js";
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from "y-protocols/awareness";
import * as Y from "yjs";
import { api } from "./api";
import { SERVER, fromBase64, toBase64 } from "./collab";

type Access = { url: string; key: string; token: string | null; expiresAt: number };
type Message = { epoch: number; update?: string; awareness?: string; vector?: string; reply?: boolean; check?: boolean };
// Realtime refuses larger messages. Bigger edits, such as a long paste, reach others through the next save.
const MAX_MESSAGE = 180_000;

let access: Access | undefined;
async function getAccess() {
  if (!access || access.expiresAt * 1000 < Date.now() + 60_000) access = await api<Access>("/api/realtime");
  return access;
}

/**
 * Sends keystrokes and cursors straight to everyone else in the document.
 * It is only a fast path: saving and the regular check with the server work without it.
 */
export class LiveChannel {
  readonly awareness: Awareness;
  connected = false;
  private client?: RealtimeClient;
  private channel?: RealtimeChannel;
  private key = "";
  private outbox: Uint8Array[] = [];
  private changedCursors = new Set<number>();
  private timer?: ReturnType<typeof setTimeout>;
  private closed = false;

  /** onCheck: someone changed something that is not in the text, so ask the server now. */
  constructor(private ydoc: Y.Doc, private epoch: number, private canSend: () => boolean, private onCheck: () => void) {
    this.awareness = new Awareness(ydoc);
    ydoc.on("update", this.onUpdate);
    this.awareness.on("update", this.onCursors);
  }

  /** Joins the document's channel. The key changes when someone loses access, and everyone else moves on. */
  async join(key: string) {
    if (this.closed || key === this.key) return;
    this.key = key;
    this.connected = false;
    if (this.channel) void this.client?.removeChannel(this.channel);
    this.channel = undefined;
    try {
      const { url, key: apikey } = await getAccess();
      if (this.closed || this.key !== key) return;
      this.client ??= new RealtimeClient(url, { params: { apikey }, accessToken: async () => (await getAccess()).token });
      await this.client.setAuth(); // joining before the token is known is refused
      if (this.closed || this.key !== key) return;
      const channel = this.channel = this.client.channel(`doc:${key}`, { config: { private: true, broadcast: { self: false } } });
      channel.on("broadcast", { event: "doc" }, ({ payload }) => this.receive(payload as Message));
      channel.subscribe((status) => {
        if (channel !== this.channel) return;
        this.connected = status === "SUBSCRIBED";
        if (!this.connected) return;
        this.send({ vector: toBase64(Y.encodeStateVector(this.ydoc)), reply: true });
        this.onCursors({ added: [this.ydoc.clientID], updated: [], removed: [] }, "local");
      });
    } catch { this.key = ""; } // the next check with the server tries again
  }

  /** Tells everyone to ask the server now, after a change to sharing, comments or page setup. */
  announce() { this.send({ check: true }); }

  close() {
    if (this.closed) return;
    removeAwarenessStates(this.awareness, [this.ydoc.clientID], "local");
    this.flush();
    this.closed = true;
    clearTimeout(this.timer);
    this.ydoc.off("update", this.onUpdate);
    this.awareness.destroy();
    void this.channel?.unsubscribe();
    void this.client?.disconnect();
  }

  private receive(message: Message) {
    if (message.check) this.onCheck();
    if (message.epoch !== this.epoch) return;
    try {
      if (message.update) Y.applyUpdate(this.ydoc, fromBase64(message.update), this);
      if (message.awareness) applyAwarenessUpdate(this.awareness, fromBase64(message.awareness), this);
      if (message.vector) {
        const missing = Y.encodeStateAsUpdate(this.ydoc, fromBase64(message.vector));
        this.send({
          update: toBase64(missing), awareness: toBase64(encodeAwarenessUpdate(this.awareness, [this.ydoc.clientID])),
          ...(message.reply && { vector: toBase64(Y.encodeStateVector(this.ydoc)) }),
        });
      }
    } catch { this.onCheck(); } // a damaged message: the saved copy is authoritative
  }

  private onUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === this || origin === SERVER) return;
    this.outbox.push(update);
    this.schedule();
  };
  private onCursors = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
    if (origin === this || origin === "timeout") return;
    for (const id of [...added, ...updated, ...removed]) this.changedCursors.add(id);
    this.schedule();
  };
  private schedule() { this.timer ??= setTimeout(() => this.flush(), 60); }

  private flush() {
    clearTimeout(this.timer);
    this.timer = undefined;
    const message: Partial<Message> = {};
    if (this.outbox.length) message.update = toBase64(Y.mergeUpdates(this.outbox));
    if (this.changedCursors.size) message.awareness = toBase64(encodeAwarenessUpdate(this.awareness, [...this.changedCursors]));
    this.outbox = [];
    this.changedCursors.clear();
    this.send(message);
  }

  private send(message: Partial<Message>) {
    // Without a connection there is nothing to queue: joining exchanges whatever was missed.
    if (!this.connected || this.closed || !this.canSend()) return;
    if ((message.update?.length ?? 0) > MAX_MESSAGE) delete message.update;
    if (Object.keys(message).length) void this.channel?.send({ type: "broadcast", event: "doc", payload: { epoch: this.epoch, ...message } });
  }
}
