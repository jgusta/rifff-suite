import { decode, encode } from "@msgpack/msgpack";
import { unzlibSync, zlibSync } from "fflate";
import { RIFFF_HEADER_SIZE } from "./constants.js";
import { readHeader, writeHeader } from "./header.js";
import { asBytes, errorMessage, isRecord, isLoopDocument, isSnapshotDocument } from "./utils.js";
import type { AudioAttachmentEntry, RifffDocument, BinaryInput, ReadOptions, ParsedRifff, WriteRifffInput, WriteOptions } from "./types.js";

function getAudioAttachments(documents: RifffDocument[]): AudioAttachmentEntry[] {
  const attachments: AudioAttachmentEntry[] = [];
  for (const [documentIndex, document] of documents.entries()) {
    // Shared documents are source metadata; their links resolve to standalone assets.
    if (document.type === "SharedRifff") continue;
    if (!document.cdn_attachments) continue;
    for (const [attachmentName, attachment] of Object.entries(document.cdn_attachments)) {
      if (!attachment) continue;
      const data = attachment.data;
      const isAudio = typeof attachment.mime === "string" && attachment.mime.startsWith("audio/");
      if (data instanceof Uint8Array || isAudio) {
        attachments.push({ documentIndex, document, attachmentName, attachment, data });
      }
    }
  }
  return attachments;
}

/** Decode an in-memory .rifff file. */
export function readRifff(input: BinaryInput, options: ReadOptions = {}): ParsedRifff {
  const bytes = asBytes(input);
  const header = readHeader(bytes, options);
  if (header.version !== 1 && header.version !== 2) throw new Error(`Unsupported RIFFF version ${header.version}`);
  let payload: Uint8Array;
  try {
    payload = unzlibSync(bytes.subarray(RIFFF_HEADER_SIZE));
  } catch (error: unknown) {
    throw new Error(`Unable to inflate RIFFF payload: ${errorMessage(error)}`, { cause: error });
  }

  let decoded: unknown;
  try {
    decoded = decode(payload, { useBigInt64: false });
  } catch (error: unknown) {
    throw new Error(`Unable to decode RIFFF MessagePack payload: ${errorMessage(error)}`, { cause: error });
  }
  if (!Array.isArray(decoded)) throw new TypeError("RIFFF MessagePack root must be an array");
  if (!decoded.every(isRecord)) throw new TypeError("Every RIFFF MessagePack array item must be an object");
  const documents = decoded as RifffDocument[];
  const loops = documents.filter(isLoopDocument);
  const rifff = documents.findLast(isSnapshotDocument) ?? null;
  return { header, documents, loops, rifff, attachments: getAudioAttachments(documents), payload };
}

/** Encode documents and a 48-byte envelope into a complete .rifff byte array. */
export function writeRifff(
  { header = {}, documents }: WriteRifffInput,
  { compressionLevel = 6 }: WriteOptions = {},
): Uint8Array {
  if (!Array.isArray(documents)) throw new TypeError("documents must be an array");
  if (header.version != null && header.version !== 1 && header.version !== 2) throw new Error(`Unsupported RIFFF version ${header.version}`);
  const inferredAppVersion = documents.findLast(isSnapshotDocument)?.app_version
    ?? documents.find((document) => Number.isInteger(document.app_version))?.app_version
    ?? 0;
  const headerBytes = writeHeader({ ...header, appVersion: header.appVersion ?? inferredAppVersion });
  const payload = encode(documents, { ignoreUndefined: false, sortKeys: false });
  const compressed = zlibSync(payload, { level: compressionLevel });
  const output = new Uint8Array(headerBytes.length + compressed.length);
  output.set(headerBytes);
  output.set(compressed, headerBytes.length);
  return output;
}
