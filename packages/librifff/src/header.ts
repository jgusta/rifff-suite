import { RIFFF_MAGIC, RIFFF_HEADER_SIZE } from "./constants.js";
import { asBytes, hexToBytes, bytesToHex, randomBytes } from "./utils.js";
import type { BinaryInput, ReadOptions, RifffHeader, RifffHeaderInput, RifffHeaderJSON } from "./types.js";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("ascii");

/** Parse the fixed 48-byte NDLS envelope. */
export function readHeader(input: BinaryInput, { strict = true }: ReadOptions = {}): RifffHeader {
  const bytes = asBytes(input);
  if (bytes.length < RIFFF_HEADER_SIZE) {
    throw new RangeError(`RIFFF input is ${bytes.length} bytes; at least ${RIFFF_HEADER_SIZE} are required`);
  }
  const magic = textDecoder.decode(bytes.subarray(0, 4));
  if (strict && magic !== RIFFF_MAGIC) {
    throw new Error(`Invalid RIFFF magic ${JSON.stringify(magic)}; expected ${JSON.stringify(RIFFF_MAGIC)}`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, RIFFF_HEADER_SIZE);
  return {
    magic,
    version: view.getUint32(4, false),
    appVersion: view.getUint32(8, false),
    formatBytes: Uint8Array.from(bytes.subarray(12, 16)),
    opaque: Uint8Array.from(bytes.subarray(16, 48)),
  };
}

/** Serialize a RIFFF header. Unknown fields are preserved byte-for-byte. */
export function writeHeader(header: RifffHeaderInput = {}): Uint8Array {
  const magic = header.magic ?? RIFFF_MAGIC;
  const magicBytes = textEncoder.encode(magic);
  if (magicBytes.length !== 4) throw new TypeError("header.magic must encode to exactly four bytes");
  const formatBytes = hexToBytes(header.formatBytes ?? "01000300", 4, "header.formatBytes");
  const opaque = header.opaque == null ? randomBytes(32) : hexToBytes(header.opaque, 32, "header.opaque");
  const output = new Uint8Array(RIFFF_HEADER_SIZE);
  output.set(magicBytes, 0);
  const view = new DataView(output.buffer);
  view.setUint32(4, header.version ?? 1, false);
  view.setUint32(8, header.appVersion ?? 0, false);
  output.set(formatBytes, 12);
  output.set(opaque, 16);
  return output;
}

export function headerToJSON(header: RifffHeader): RifffHeaderJSON {
  return {
    magic: header.magic,
    version: header.version,
    appVersion: header.appVersion,
    formatBytes: bytesToHex(header.formatBytes),
    opaque: bytesToHex(header.opaque),
  };
}
