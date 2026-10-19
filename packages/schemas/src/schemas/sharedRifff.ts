import * as z from "zod"
import type { ReactionCountsData, SharedRifffCommentData, SharedRifffData } from "../types.js"
import { CdnAttachmentsSchema } from "./cdnAttach.js"
import { LoopSchema } from "./loop.js"
import { RifffSchema } from "./rifff.js"

export const SharedRifffCommentSchema = z.object({
  id: z.string(),
  userId: z.string(),
  message: z.string(),
  dateTime: z.number(),
  dateTimeIso: z.string(),
  canDelete: z.boolean(),
}) satisfies z.ZodType<SharedRifffCommentData>

export const ReactionCountsSchema = z.record(
  z.string(),
  z.number().optional(),
) satisfies z.ZodType<ReactionCountsData>

const SharedRifffBase = z.object({
  _id: z.string(),
  _rev: z.string(),
  type: z.literal("SharedRifff"),
  action_timestamp: z.number(),
  action_timestamp_iso: z.string(),
  cdn_attachments: CdnAttachmentsSchema,
  commentCount: z.number(),
  comments: z.array(SharedRifffCommentSchema),
  creators: z.array(z.string()),
  doc_id: z.string(),
  image: z.boolean(),
  image_url: z.string(),
  loops: z.array(LoopSchema),
  private: z.boolean(),
  react_counts: ReactionCountsSchema,
  title: z.string(),
  user: z.string(),
  liked_by_current_user: z.boolean().optional(),
})

export const SharedRifffSchema = z.intersection(
  SharedRifffBase,
  z.object({
    rifff: RifffSchema,
  }),
) satisfies z.ZodType<SharedRifffData>

export default SharedRifffSchema
