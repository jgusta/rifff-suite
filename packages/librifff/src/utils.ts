import type { BinaryInput, RifffDocument, LoopDocument, RifffSnapshotDocument } from "./types.js";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function asBytes(input: BinaryInput, name = "input"): Uint8Array {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  throw new TypeError(`${name} must be a Uint8Array, ArrayBuffer, or ArrayBuffer view`);
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(value: Uint8Array | string, expectedLength: number, name: string): Uint8Array {
  if (value instanceof Uint8Array) {
    if (value.length !== expectedLength) throw new RangeError(`${name} must contain ${expectedLength} bytes`);
    return value;
  }
  if (!/^[0-9a-f]*$/iu.test(value) || value.length !== expectedLength * 2) {
    throw new TypeError(`${name} must be a ${expectedLength * 2}-character hexadecimal string`);
  }
  const pairs = value.match(/../gu);
  if (!pairs) throw new TypeError(`${name} cannot be empty`);
  return Uint8Array.from(pairs, (pair) => Number.parseInt(pair, 16));
}

export function randomBytes(length: number): Uint8Array {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("No secure random-number generator is available; provide header.opaque explicitly");
  }
  return globalThis.crypto.getRandomValues(new Uint8Array(length));
}

export function isLoopDocument(document: RifffDocument): document is LoopDocument {
  return document.type === "Loop";
}

export function isSnapshotDocument(document: RifffDocument): document is RifffSnapshotDocument {
  return document.type === "Rifff";
}
