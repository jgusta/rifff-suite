import type * as z from "zod";
import { LoopSchema } from "./schemas/loop.js";
import { RifffSchema } from "./schemas/rifff.js";
import { SharedRifffSchema } from "./schemas/sharedRifff.js";

export function schemaForDocument(document: unknown): z.ZodType | undefined {
  if (!document || typeof document !== "object" || !("type" in document)) {
    return undefined
  }

  switch (document.type) {
    case "Loop":
      return LoopSchema
    case "Rifff":
      return RifffSchema
    case "SharedRifff":
      return SharedRifffSchema
    default:
      return undefined
  }
}
