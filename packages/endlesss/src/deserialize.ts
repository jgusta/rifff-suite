import * as z from "zod"
import type { EndlesssApiDocumentData, LoopData, RifffData, SharedRifffData } from "./types.js"
import { LoopSchema } from "./schemas/loop.js"
import { RifffSchema } from "./schemas/rifff.js"
import { SharedRifffSchema } from "./schemas/sharedRifff.js"

export class JsonDeserializeError extends Error {
  override readonly cause: unknown

  constructor(message: string, cause?: unknown) {
    super(message)
    this.name = "JsonDeserializeError"
    this.cause = cause
  }
}

export class JsonValidationError extends Error {
  override readonly cause: unknown

  constructor(
    message: string,
    public readonly issues: z.core.$ZodIssue[],
    cause?: unknown,
  ) {
    super(message)
    this.name = "JsonValidationError"
    this.cause = cause
  }
}

export const deserializeJson = <T>(json: string, schema: z.ZodType<T>): T => {
  let value: unknown

  try {
    value = JSON.parse(json)
  } catch (error) {
    throw new JsonDeserializeError("Invalid JSON", error)
  }

  const result = schema.safeParse(value)
  if (!result.success) {
    throw new JsonValidationError("JSON did not match schema", result.error.issues, result.error)
  }

  return result.data
}

export const deserializeLoopJson = (json: string): LoopData =>
  deserializeJson(json, LoopSchema)

export const deserializeRifffJson = (json: string): RifffData =>
  deserializeJson(json, RifffSchema)

export const deserializeSharedRifffJson = (json: string): SharedRifffData =>
  deserializeJson(json, SharedRifffSchema)

export const deserializeEndlesssApiDocumentJson = (json: string): EndlesssApiDocumentData => {
  let value: unknown

  try {
    value = JSON.parse(json)
  } catch (error) {
    throw new JsonDeserializeError("Invalid JSON", error)
  }

  if (!value || typeof value !== "object" || !("type" in value)) {
    throw new JsonValidationError("JSON document is missing a type field", [])
  }

  switch (value.type) {
    case "Loop":
      return LoopSchema.parse(value)
    case "Rifff":
      return RifffSchema.parse(value)
    case "SharedRifff":
      return SharedRifffSchema.parse(value)
    default:
      throw new JsonValidationError(`Unsupported document type: ${String(value.type)}`, [])
  }
}
