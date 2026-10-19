import { readRifff } from "./codec.js";
import { md5Hex } from "./md5.js";
import { errorMessage, isSnapshotDocument } from "./utils.js";
import type { BinaryInput, VerificationResult, ParsedRifff } from "./types.js";

const textEncoder = new TextEncoder();

function beginsWithAscii(data: Uint8Array, text: string): boolean {
  if (data.length < text.length) return false;
  return textEncoder.encode(text).every((byte, index) => data[index] === byte);
}

/** Validate structure, attachment integrity, and playback references. */
export function verifyRifff(input: BinaryInput): VerificationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let parsed: ParsedRifff;
  try {
    parsed = readRifff(input);
  } catch (error: unknown) {
    return { ok: false, errors: [errorMessage(error)], warnings, stats: null };
  }
  const maxLoops = parsed.header.version === 2 ? 16 : 8;
  if (parsed.header.version === 2) {
    const covers = parsed.documents.filter((doc) => doc.type === "CoverArt");
    if (covers.length > 1) errors.push("V2 permits at most one CoverArt document");
    for (const doc of parsed.documents) {
      if (doc.type === "SharedRifff") continue;
      for (const [name, attachment] of Object.entries(doc.cdn_attachments ?? {})) {
        if (!attachment) continue;
        const allowed = doc.type === "Loop" ? attachment.mime?.startsWith("audio/")
          : ((doc.type === "CoverArt" && name === "cover") || (doc.type === "Avatar" && name === "avatar")) && attachment.mime?.startsWith("image/");
        if (!allowed) errors.push("V2 attachments must be loop audio, CoverArt, or Avatar images");
        if (!(attachment.data instanceof Uint8Array)) errors.push(`${doc.type} / ${name}: embedded data is missing`);
      }
      if (doc.type === "Asset") errors.push("V2 does not support arbitrary Asset documents");
      if (doc.type === "CoverArt" && !doc.cdn_attachments?.cover) errors.push("CoverArt requires a cover attachment");
      if (doc.type === "Avatar" && !doc.cdn_attachments?.avatar) errors.push("Avatar requires an avatar attachment");
    }
  }
  if (parsed.loops.length > maxLoops) errors.push(`Found ${parsed.loops.length} loops; RIFFF v${parsed.header.version} supports at most ${maxLoops}`);
  if (!parsed.rifff) errors.push("No document with type \"Rifff\" was found");
  if (parsed.documents.filter(isSnapshotDocument).length > 1) warnings.push("More than one Rifff snapshot document was found");

  for (const item of parsed.attachments) {
    const label = `${item.document._id ?? `document ${item.documentIndex}`} / ${item.attachmentName}`;
    if (!(item.data instanceof Uint8Array)) {
      errors.push(`${label}: audio data is missing`);
      continue;
    }
    if (typeof item.attachment.length === "number" && Number.isInteger(item.attachment.length)
      && item.attachment.length !== item.data.length) {
      errors.push(`${label}: metadata length ${item.attachment.length} does not match ${item.data.length} bytes`);
    }
    if (typeof item.attachment.hash === "string") {
      const actual = md5Hex(item.data);
      if (actual.toLowerCase() !== item.attachment.hash.toLowerCase()) {
        errors.push(`${label}: MD5 is ${actual}, expected ${item.attachment.hash}`);
      }
    }
    if (item.attachment.mime === "audio/ogg" && !beginsWithAscii(item.data, "OggS")) {
      warnings.push(`${label}: MIME type is audio/ogg but data lacks an OggS signature`);
    }
    if (item.attachment.mime === "audio/flac" && !beginsWithAscii(item.data, "fLaC")) {
      warnings.push(`${label}: MIME type is audio/flac but data lacks an fLaC signature`);
    }
  }

  const loopIds = new Set(parsed.loops.map((loop) => loop._id));
  if (parsed.header.version === 2 && (loopIds.size !== parsed.loops.length || parsed.loops.some((loop) => !loop._id))) {
    errors.push("V2 loops require unique nonempty _id values");
  }
  const playback = parsed.rifff?.state?.playback;
  if (playback != null && playback.length > maxLoops) errors.push(`Playback exceeds ${maxLoops} slots`);
  if (parsed.header.version === 1 && playback != null && playback.length !== 8) warnings.push(`Rifff snapshot has ${playback.length} playback slots; expected 8`);
  if (playback) {
    for (const [index, layer] of playback.entries()) {
      const loopId = layer.slot?.current?.currentLoop;
      if (loopId != null && !loopIds.has(loopId)) errors.push(`Playback slot ${index + 1} references missing loop ${loopId}`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      envelopeVersion: parsed.header.version,
      appVersion: parsed.header.appVersion,
      documents: parsed.documents.length,
      loops: parsed.loops.length,
      audioFiles: parsed.attachments.filter((item) => item.data instanceof Uint8Array && item.attachment.mime?.startsWith("audio/")).length,
      inflatedBytes: parsed.payload.length,
    },
  };
}
