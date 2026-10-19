import { readRifff, writeRifff } from "./codec.js";
import { verifyRifff } from "./verification.js";
import { md5Hex } from "./md5.js";
import type { BinaryInput, RifffDocument, WriteOptions } from "./types.js";

/** Preserve metadata and identifiers, dropping CouchDB revisions and unused effects. */
function clean(value: unknown): unknown {
  if (value instanceof Uint8Array) return value.slice();
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([key, item]) =>
      key !== "_rev" && !(key === "effects" && emptyEffects(item)),
    ).map(([key, item]) => [key, clean(item)]));
  }
  return value;
}

function emptyEffects(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value !== "object") return false;
  return Object.values(value).every(emptyEffects);
}

/** V2 retains the NDLS envelope and document array but is not an Endlesss export. */
export function writeRifffV2(documents: RifffDocument[], options?: WriteOptions): Uint8Array {
  const bytes = writeRifff({ header: { version: 2, formatBytes: "01000300", opaque: new Uint8Array(32) }, documents: clean(documents) as RifffDocument[] }, options);
  const result = verifyRifff(bytes);
  if (!result.ok) throw new Error(`Invalid v2 RIFFF: ${result.errors.join("; ")}`);
  return bytes;
}

/** Lossless audio migration; no network requests or transcoding. */
export function convertToV2(input: BinaryInput, options?: WriteOptions): Uint8Array {
  return writeRifffV2(readRifff(input).documents, options);
}

export interface SharedImportOptions extends WriteOptions {
  fetch?: typeof globalThis.fetch;
  signal?: AbortSignal;
  /** Maximum bytes for each fetched asset (default 128 MiB). */
  maxAssetBytes?: number;
  /** Maximum total downloaded bytes (default 512 MiB). */
  maxTotalBytes?: number;
}

/** Import loop audio and the RIFFF cover, retaining other links only as metadata. */
export async function importSharedRifff(input: Record<string, unknown>, options: SharedImportOptions = {}): Promise<Uint8Array> {
  const shared = clean(input) as Record<string, unknown>;
  if (!shared.rifff || typeof shared.rifff !== "object" || Array.isArray(shared.rifff) || !Array.isArray(shared.loops)) {
    throw new TypeError("Shared RIFFF requires a rifff object and loops array");
  }
  const documents = clean([...shared.loops, shared.rifff]) as RifffDocument[];
  if (!documents.every((doc) => doc && typeof doc === "object" && !Array.isArray(doc))) throw new TypeError("Invalid shared documents");
  const urls = new Set<string>();
  const collect = (value: unknown): void => {
    if (typeof value === "string" && /^https?:\/\//iu.test(value)) {
      const url = new URL(value);
      if (url.username || url.password) throw new Error("Asset URLs must not contain credentials");
      urls.add(value);
    } else throw new Error("Media URLs must use HTTP(S)");
  };
  for (const doc of documents) {
    if (doc.type !== "Loop") { delete doc.cdn_attachments; continue; }
    doc.cdn_attachments = Object.fromEntries(Object.entries(doc.cdn_attachments ?? {}).filter(([, attachment]) => attachment?.mime?.startsWith("audio/")));
    for (const attachment of Object.values(doc.cdn_attachments)) collect(attachment?.url);
  }
  const coverUrl = (shared.rifff as Record<string, unknown>).image;
  if (typeof coverUrl === "string" && coverUrl) collect(coverUrl);
  const avatarUrls = new Set<string>();
  const collectAvatars = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    const record = value as Record<string, unknown>;
    if (typeof record.mime === "string" && record.mime.startsWith("image/") && typeof record.url === "string") avatarUrls.add(record.url);
    for (const [key, item] of Object.entries(record)) {
      if (/^(image_url|avatar|avatar_url|avatarUrl|avatarURL|profile_image_url)$/u.test(key) && typeof item === "string" && item) avatarUrls.add(item);
      else collectAvatars(item);
    }
  };
  collectAvatars(shared);
  avatarUrls.delete(String(coverUrl));
  for (const url of avatarUrls) collect(url);
  const fetcher = options.fetch ?? globalThis.fetch;
  if (!fetcher) throw new Error("A fetch implementation is required");
  const maxAsset = options.maxAssetBytes ?? 128 * 1024 * 1024;
  const maxTotal = options.maxTotalBytes ?? 512 * 1024 * 1024;
  if (!(maxAsset > 0 && maxTotal > 0)) throw new RangeError("Download limits must be positive");
  let total = 0;
  const assets = new Map<string, { data: Uint8Array; mime: string; hash: string; length: number; url: string }>();
  for (const url of urls) {
    let response: Response;
    try {
      response = await fetcher(url, { signal: options.signal ?? AbortSignal.timeout(60_000) });
    } catch (error) {
      throw new Error(`Asset download failed: ${url}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
    if (!response.ok) throw new Error(`Asset download failed (${response.status}): ${url}`);
    if (!response.body) throw new Error(`Asset response has no body: ${url}`);
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        length += chunk.value.length;
        total += chunk.value.length;
        if (length > maxAsset || total > maxTotal) throw new Error(`Asset download limit exceeded: ${url}`);
        chunks.push(chunk.value);
      }
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    } finally { reader.releaseLock(); }
    const data = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
    assets.set(url, { data, length, hash: md5Hex(data), url, mime: response.headers.get("content-type")?.split(";")[0]?.trim() || "application/octet-stream" });
  }
  for (const doc of documents) {
    for (const attachment of Object.values(doc.cdn_attachments ?? {})) {
      if (!attachment?.url) continue;
      const asset = assets.get(attachment.url);
      if (!asset) throw new Error(`Missing asset: ${attachment.url}`);
      Object.assign(attachment, asset, { mime: attachment.mime ?? asset.mime });
    }
  }
  documents.push({ ...shared, type: "SharedRifff" });
  if (typeof coverUrl === "string" && coverUrl) {
    const cover = assets.get(coverUrl)!;
    if (!cover.mime.startsWith("image/")) throw new Error("RIFFF cover must have an image MIME type");
    documents.push({ type: "CoverArt", cdn_attachments: { cover } });
  }
  for (const url of avatarUrls) {
    const avatar = assets.get(url)!;
    if (!avatar.mime.startsWith("image/")) throw new Error(`Avatar must have an image MIME type: ${url}`);
    documents.push({ type: "Avatar", cdn_attachments: { avatar } });
  }
  return writeRifffV2(documents, options);
}
