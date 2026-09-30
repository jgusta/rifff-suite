import * as z from "zod"
import type { LoopData } from "../types.js"
import { CdnAttachmentsSchema } from "./cdnAttach.js"

export const LoopSchema = z.object({
  _id: z.string(),
  _rev: z.string(),
  type: z.literal("Loop"),
  app_version: z.number(),
  barLength: z.number(),
  bps: z.number(),
  cdn_attachments: CdnAttachmentsSchema,
  colourHistory: z.array(z.string()),
  created: z.number(),
  creatorUserName: z.string(),
  isBass: z.boolean(),
  isDrum: z.boolean(),
  isMic: z.boolean(),
  isNote: z.boolean(),
  length: z.number(),
  length16ths: z.number(),
  originalPitch: z.number(),
  presetName: z.string(),
  primaryColour: z.string(),
  sampleRate: z.number(),
  bufferPath: z.string().optional(),
  bufferURL: z.string().optional(),
  isNormalised: z.boolean().optional(),
  maxAllowedPeakLevel: z.number().optional(),
  peakLevel: z.number().optional(),
}) satisfies z.ZodType<LoopData>

export default LoopSchema
