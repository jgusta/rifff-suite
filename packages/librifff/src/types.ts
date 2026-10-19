import type { EXTRACT_SCHEMA } from "./constants.js";

export type BinaryInput = Uint8Array | ArrayBuffer | ArrayBufferView;
export type CompressionLevel = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface RifffHeader {
  magic: string;
  version: number;
  appVersion: number;
  formatBytes: Uint8Array;
  opaque: Uint8Array;
}

export interface RifffHeaderInput {
  magic?: string;
  version?: number;
  appVersion?: number;
  formatBytes?: Uint8Array | string;
  opaque?: Uint8Array | string;
}

export interface RifffHeaderJSON {
  magic: string;
  version: number;
  appVersion: number;
  formatBytes: string;
  opaque: string;
}

export interface AudioAttachment {
  mime?: string;
  url?: string;
  hash?: string;
  length?: number;
  endpoint?: string;
  key?: string;
  data?: Uint8Array;
  [key: string]: unknown;
}

export type CdnAttachments = Record<string, AudioAttachment | undefined>;

export interface PlaybackCurrent {
  currentLoop?: string;
  type?: string;
  gain?: number;
  on?: boolean | number;
  [key: string]: unknown;
}

export interface PlaybackLayer {
  slot?: { current?: PlaybackCurrent | null; [key: string]: unknown };
  [key: string]: unknown;
}

export interface RifffState {
  bps?: number;
  barLength?: number;
  playback?: PlaybackLayer[];
  [key: string]: unknown;
}

export interface BaseRifffDocument {
  type?: string;
  _id?: string;
  app_version?: number;
  cdn_attachments?: CdnAttachments;
  [key: string]: unknown;
}

export interface LoopDocument extends BaseRifffDocument {
  type: "Loop";
  creatorUserName?: string;
  presetName?: string;
  sampleRate?: number;
  length16ths?: number;
}

export interface RifffSnapshotDocument extends BaseRifffDocument {
  type: "Rifff";
  state?: RifffState;
  userName?: string;
  created?: number;
  root?: number;
  scale?: number;
}

export type RifffDocument = BaseRifffDocument | LoopDocument | RifffSnapshotDocument;

export interface AudioAttachmentEntry {
  documentIndex: number;
  document: RifffDocument;
  attachmentName: string;
  attachment: AudioAttachment;
  data: Uint8Array | undefined;
}

export interface ParsedRifff {
  header: RifffHeader;
  documents: RifffDocument[];
  loops: LoopDocument[];
  rifff: RifffSnapshotDocument | null;
  attachments: AudioAttachmentEntry[];
  payload: Uint8Array;
}

export interface ReadOptions { strict?: boolean }
export interface WriteOptions { compressionLevel?: CompressionLevel }
export interface WriteRifffInput { header?: RifffHeaderInput; documents: RifffDocument[] }

export type ExtractedValue =
  | null | boolean | number | string
  | ExtractedValue[]
  | { [key: string]: ExtractedValue };

export interface RifffExtractMetadata {
  schema: typeof EXTRACT_SCHEMA;
  header: RifffHeaderJSON;
  documents: ExtractedValue[];
}

export interface ExtractedFile {
  name: string;
  data: Uint8Array;
  mime: string | null;
  loopId: string | null;
  attachmentName: string;
}

export interface DecomposedRifff {
  metadata: RifffExtractMetadata;
  files: ExtractedFile[];
  parsed: ParsedRifff;
}

export type ExtractedFilesInput =
  | Map<string, BinaryInput>
  | readonly { name: string; data: BinaryInput }[]
  | Record<string, BinaryInput>;

export interface VerificationStats {
  envelopeVersion: number;
  appVersion: number;
  documents: number;
  loops: number;
  audioFiles: number;
  inflatedBytes: number;
}

export interface VerificationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: VerificationStats | null;
}

export interface RifffInspection {
  header: RifffHeaderJSON;
  rifff: {
    id: string | null;
    userName: string | null;
    created: number | null;
    bpm: number | null;
    barLength: number | null;
    root: number | null;
    scale: number | null;
  } | null;
  loops: Array<{
    id: string | null;
    layer: number | null;
    on: boolean | null;
    gain: number | null;
    creator: string | null;
    preset: string | null;
    sampleRate: number | null;
    length16ths: number | null;
    mime: string | null;
    audioBytes: number;
  }>;
}
