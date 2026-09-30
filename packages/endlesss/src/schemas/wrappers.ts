import * as z from "zod"
import type { CouchRow, LoopData, RifffData } from "../types.js"
import { LoopSchema } from "./loop.js"
import { RifffSchema } from "./rifff.js"
export const DataRifffCollectionSchema = z.object({
  data: z.array(RifffSchema),
  start: z.number(),
  startISO: z.string(),
  end: z.number(),
  endISO: z.string(),
  meta: z.object({
    total_hits: z.number(),
    skip: z.number(),
    limit: z.number()
  })
})

export const DataRifffWrapperSchema = z.object({
  data: z.array(RifffSchema),
  ok: z.boolean().optional()
})

export const DocBase = z.object({
  id: z.string(),
  key: z.string(),
  value: z.object({
    rev: z.string()
  }),
})

export const UntypedJamSchema = z.object({
  bio: z.string(),
  image: z.string(),
  jamId: z.string(),
  members: z.array(z.string()),
  name: z.string(),
  owner: z.string(),
  rifff: RifffSchema
})

export const DocUntypedJamWrapperSchema = z.object({
  data: z.array(UntypedJamSchema),
  ok: z.boolean().optional()
})

export const DocRifffSchema = z.intersection(
  DocBase,
  z.object({
    doc: RifffSchema
  })
) satisfies z.ZodType<CouchRow<RifffData>>

export const DocLoopSchema = z.intersection(
  DocBase,
  z.object({
    doc: LoopSchema
  })
) satisfies z.ZodType<CouchRow<LoopData>>

// export const BulkDocsSchema = z.object({
//   "total_rows": 47219,
//   "offset": null,
//   rows: z.array(z.DocRifffSchema)
