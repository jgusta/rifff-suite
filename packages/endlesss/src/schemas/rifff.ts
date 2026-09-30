import * as z from "zod"
import type { DspSlotData, LooperData, RifffData, RifffStateData, RifffTrackData } from "../types.js"

export const LooperSchema = z.object({
  on: z.boolean(),
  type: z.literal("Looper"),
  currentLoop: z.string(),
  gain: z.number(),
}) satisfies z.ZodType<LooperData>

export const DspSlotSchema: z.ZodType<DspSlotData> = z.object({
  current: z.unknown().nullable().nonoptional(),
  type: z.literal("DSP").optional(),
})

export const LooperSlotSchema = z.object({
  current: LooperSchema.nullable().nonoptional(),
  type: z.literal("DSP").optional(),
}) satisfies z.ZodType<DspSlotData<LooperData>>

export const RifffTrackSchema = z.object({
  effects: z.object({
    slots: z.array(DspSlotSchema),
    type: z.literal("DSP").optional(),
  }),
  slot: LooperSlotSchema,
  type: z.literal("DSP").optional(),
}) satisfies z.ZodType<RifffTrackData>

export const RifffStateSchema = z.object({
  barLength: z.number(),
  bps: z.number(),
  playback: z.array(RifffTrackSchema),
  type: z.literal("DSP").optional(),
}) satisfies z.ZodType<RifffStateData>

export const RifffSchema = z.object({
  _id: z.string(),
  _rev: z.string(),
  type: z.literal("Rifff"),
  app_version: z.number(),
  brightness: z.number(),
  colour: z.string(),
  created: z.number(),
  layerColours: z.array(z.string()),
  magnitude: z.number(),
  peakData: z.array(z.number()),
  root: z.number(),
  scale: z.number(),
  sentBy: z.string(),
  state: RifffStateSchema,
  userName: z.string(),
  image: z.string().optional(),
  jamId: z.string().optional(),
}) satisfies z.ZodType<RifffData>

export default RifffSchema
