import { z } from "zod";
import { isStorableText } from "./editor-schema";

export const titleSchema = z.string().trim()
  .min(1, "Title cannot be empty.").max(120, "Title must be 120 characters or fewer.")
  .refine(isStorableText, "Title contains unsupported characters.");
export const idSchema = z.uuid();
export const createSchema = z.strictObject({ title: titleSchema.optional() });
export const patchSchema = z.strictObject({
  expectedRevision: z.number().int().min(0).max(2147483647),
  title: titleSchema.optional(),
  content: z.unknown().optional(), // structure is checked by validateContent
}).refine((v) => v.title !== undefined || v.content !== undefined, "Nothing to update.");
export const shareSchema = z.strictObject({ email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")) });
