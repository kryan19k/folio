import { z } from "zod";
import { isStorableText } from "./editor-schema";

export const titleSchema = z.string().trim()
  .min(1, "Title cannot be empty.").max(120, "Title must be 120 characters or fewer.")
  .refine(isStorableText, "Title contains unsupported characters.");
export const idSchema = z.uuid();
export const createSchema = z.strictObject({ title: titleSchema.optional(), content: z.unknown().optional() });
export const roleSchema = z.enum(["viewer", "editor"]);
export const MAX_COLLAB_STATE = 2_000_000;
export const patchSchema = z.strictObject({
  collabState: z.string().max(MAX_COLLAB_STATE).regex(/^[A-Za-z0-9+/]+={0,2}$/).optional(),
  expectedRevision: z.number().int().min(0).max(2147483647),
  title: titleSchema.optional(),
  content: z.unknown().optional(), // structure is checked by validateContent
}).refine((v) => v.title !== undefined || v.content !== undefined, "Nothing to update.");
export const shareSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  role: roleSchema.default("viewer"),
});
const margin = z.number().min(0).max(3);
export const pageSchema = z.strictObject({
  size: z.enum(["letter", "a4", "legal"]), landscape: z.boolean(),
  margins: z.strictObject({ top: margin, right: margin, bottom: margin, left: margin }),
  header: z.string().max(200).refine(isStorableText), footer: z.string().max(200).refine(isStorableText), numbers: z.boolean(),
});
export const stateSchema = z.strictObject({ page: pageSchema.nullable().optional(), favorite: z.boolean().optional(), trashed: z.boolean().optional() });
export const commentSchema = z.strictObject({
  body: z.string().trim().min(1, "Write a comment first.").max(2000, "Comments can be up to 2,000 characters.").refine(isStorableText),
  parentId: z.uuid().optional(),
  quote: z.string().max(300).refine(isStorableText).optional(),
  position: z.number().int().min(0).max(2147483647).optional(),
});
export const resolveSchema = z.strictObject({ resolved: z.boolean() });
