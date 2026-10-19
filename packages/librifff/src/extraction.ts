import { EXTRACT_SCHEMA } from "./constants.js";
import { readRifff, writeRifff } from "./codec.js";
import { headerToJSON } from "./header.js";
import { md5Hex } from "./md5.js";
import { asBytes, isRecord } from "./utils.js";
import type { AudioAttachment, ExtractedFile, ExtractedValue, BinaryInput, DecomposedRifff, RifffExtractMetadata, ExtractedFilesInput, WriteOptions, RifffDocument } from "./types.js";

function extensionFor(attachment: AudioAttachment): string {
  const mime = attachment.mime?.toLowerCase();
  if (mime === "audio/ogg" || mime === "application/ogg") return "ogg";
  if (mime === "audio/flac") return "flac";
  if (mime === "audio/wav" || mime === "audio/x-wav" || mime === "audio/wave") return "wav";
  if (mime === "audio/mpeg") return "mp3";
  if (mime === "audio/aiff" || mime === "audio/x-aiff") return "aif";
  if (mime === "audio/aac") return "aac";
  if (mime === "audio/mp4") return "m4a";
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "bin";
}

function safeStem(value: unknown, fallback: string): string {
  const stem = String(value ?? fallback).replace(/[^a-z0-9._-]+/giu, "-").replace(/^-+|-+$/gu, "");
  return stem || fallback;
}

function cloneWithExternalFiles(
  value: unknown,
  fileByData: Map<Uint8Array, ExtractedFile>,
  path: Array<string | number> = [],
): ExtractedValue {
  if (value instanceof Uint8Array) {
    const file = fileByData.get(value);
    if (!file) throw new Error(`Unexpected binary value at ${path.join(".")}`);
    return { $rifffFile: file.name };
  }
  if (Array.isArray(value)) return value.map((item, index) => cloneWithExternalFiles(item, fileByData, [...path, index]));
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, cloneWithExternalFiles(item, fileByData, [...path, key])]),
    );
  }
  if (value === null || typeof value === "boolean" || typeof value === "number" || typeof value === "string") return value;
  throw new TypeError(`Unsupported metadata value at ${path.join(".")}: ${typeof value}`);
}

/** Split a RIFFF into JSON-safe metadata and named audio byte arrays. */
export function decomposeRifff(input: BinaryInput): DecomposedRifff {
  const parsed = readRifff(input);
  const files: ExtractedFile[] = [];
  const fileByData = new Map<Uint8Array, ExtractedFile>();
  for (const [index, item] of parsed.attachments.entries()) {
    if (!(item.data instanceof Uint8Array)) continue;
    const description = item.document.type === "Loop"
      ? `${safeStem(item.document.creatorUserName, "Unknown creator")} - ${safeStem(item.document.presetName, "Untitled loop")}`
      : `${item.attachment.mime?.startsWith("image/") ? "Artwork" : "Asset"} - ${safeStem(item.attachmentName, "file")}`;
    const name = `${String(index + 1).padStart(2, "0")} - ${description}.${extensionFor(item.attachment)}`;
    const file: ExtractedFile = {
      name,
      data: item.data,
      mime: item.attachment.mime ?? null,
      loopId: item.document.type === "Loop" ? item.document._id ?? null : null,
      attachmentName: item.attachmentName,
    };
    files.push(file);
    fileByData.set(item.data, file);
  }
  const metadata: RifffExtractMetadata = {
    schema: EXTRACT_SCHEMA,
    header: headerToJSON(parsed.header),
    documents: cloneWithExternalFiles(parsed.documents, fileByData) as ExtractedValue[],
  };
  return { metadata, files, parsed };
}

function normalizeFiles(files: ExtractedFilesInput): Map<string, Uint8Array> {
  if (files instanceof Map) return new Map(Array.from(files, ([name, data]) => [name, asBytes(data, name)]));
  if (Array.isArray(files)) return new Map(files.map((file) => [file.name, asBytes(file.data, file.name)]));
  if (files && typeof files === "object") {
    return new Map(Object.entries(files).map(([name, data]) => [name, asBytes(data, name)]));
  }
  throw new TypeError("files must be a Map, an array of {name, data}, or an object of byte arrays");
}

function hydrateFiles(
  value: ExtractedValue,
  files: Map<string, Uint8Array>,
  path: Array<string | number> = [],
): unknown {
  if (Array.isArray(value)) return value.map((item, index) => hydrateFiles(item, files, [...path, index]));
  if (isRecord(value)) {
    if (Object.keys(value).length === 1 && typeof value.$rifffFile === "string") {
      const data = files.get(value.$rifffFile);
      if (!data) throw new Error(`Missing extracted file ${JSON.stringify(value.$rifffFile)} at ${path.join(".")}`);
      return data;
    }
    const output: Record<string, unknown> = Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, hydrateFiles(item as ExtractedValue, files, [...path, key])]),
    );
    if (output.data instanceof Uint8Array) {
      output.length = output.data.length;
      output.hash = md5Hex(output.data);
    }
    return output;
  }
  return value;
}

/** Rebuild a .rifff from decomposeRifff metadata and its external files. */
export function composeRifff(metadata: RifffExtractMetadata, files: ExtractedFilesInput, options?: WriteOptions): Uint8Array {
  if (!metadata || metadata.schema !== EXTRACT_SCHEMA) {
    throw new TypeError(`metadata.schema must be ${JSON.stringify(EXTRACT_SCHEMA)}`);
  }
  if (!Array.isArray(metadata.documents)) throw new TypeError("metadata.documents must be an array");
  const hydrated = hydrateFiles(metadata.documents, normalizeFiles(files));
  if (!Array.isArray(hydrated) || !hydrated.every(isRecord)) {
    throw new TypeError("metadata.documents must hydrate to an array of objects");
  }
  return writeRifff({ header: metadata.header, documents: hydrated as RifffDocument[] }, options);
}
