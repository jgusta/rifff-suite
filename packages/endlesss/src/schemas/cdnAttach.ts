import * as z from "zod"
import type { CdnAttachmentData, CdnAttachmentType as CdnAttachmentKey, CdnAttachmentsData } from "../types.js"

export const CdnAttachmentSchema = z.object({
  endpoint: z.string(),
  hash: z.string(),
  key: z.string(),
  length: z.number(),
  mime: z.string(),
  url: z.string(),
  bucket: z.string().optional(),
}) satisfies z.ZodType<CdnAttachmentData>

const CdnAttachmentKey = z.enum([
  "shared_rifff",
  "oggAudio",
  "flacAudio",
  "avatars",
] satisfies [CdnAttachmentKey, ...CdnAttachmentKey[]])

export const CdnAttachmentsSchema = z.partialRecord(
  CdnAttachmentKey,
  CdnAttachmentSchema,
) satisfies z.ZodType<CdnAttachmentsData>

export default CdnAttachmentsSchema
