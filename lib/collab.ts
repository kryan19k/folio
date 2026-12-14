import type { JSONContent } from "@tiptap/core";
import { prosemirrorToYXmlFragment, yXmlFragmentToProseMirrorRootNode } from "@tiptap/y-tiptap";
import * as Y from "yjs";
import { cleanContent, schema } from "./editor-schema";

export const FIELD = "content";
/** Changes that arrived from the server, as opposed to this editor. */
export const SERVER = Symbol("server");

export function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
export const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/**
 * Opens the shared history of a document. One that has none yet is built from its JSON with a
 * fixed client ID, so everyone who opens it builds byte-for-byte the same history and can merge.
 */
export function openHistory(content: JSONContent, state: string | null) {
  const ydoc = new Y.Doc();
  if (state) Y.applyUpdate(ydoc, fromBase64(state), SERVER);
  else {
    const seed = new Y.Doc();
    seed.clientID = 1;
    prosemirrorToYXmlFragment(schema.nodeFromJSON(cleanContent(content)), seed.getXmlFragment(FIELD));
    Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(seed), SERVER);
    seed.destroy();
  }
  return ydoc;
}

export const readContent = (ydoc: Y.Doc): JSONContent =>
  schema.nodeFromJSON(cleanContent(yXmlFragmentToProseMirrorRootNode(ydoc.getXmlFragment(FIELD), schema).toJSON())).toJSON();
