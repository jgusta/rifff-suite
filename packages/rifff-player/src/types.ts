import type { LoopData, RifffData, SharedRifffData } from "@rifff/endlesss";

export type EndlesssLoop = Pick<LoopData, "_id" | "bps" | "cdn_attachments"> &
  Partial<Omit<LoopData, "_id" | "bps" | "cdn_attachments">>;

export interface EndlesssLooper {
  on: boolean;
  currentLoop: string;
  gain: number;
}

export interface EndlesssPlaybackTrack {
  slot: { current: EndlesssLooper | null };
}

export interface EndlesssRifff {
  _id?: RifffData["_id"];
  state: {
    bps: number;
    playback: EndlesssPlaybackTrack[];
  };
}

export interface RifffPlaybackDocument {
  rifff: EndlesssRifff;
  loops: EndlesssLoop[];
}

export type RifffPlaybackInput = SharedRifffData | RifffPlaybackDocument;

export interface PlayerTrack {
  readonly index: number;
  readonly loop: EndlesssLoop;
  readonly gain: number;
  readonly playbackRate: number;
  readonly muted: boolean;
}

export type PlayerState = "empty" | "loading" | "ready" | "playing" | "paused" | "disposed";

export interface RifffPlayerOptions {
  audioContext?: AudioContext;
  fetch?: typeof globalThis.fetch;
  resolveAudio?: (loop: EndlesssLoop) => Promise<ArrayBuffer>;
  startDelay?: number;
}

export interface PlayerStateEvent {
  state: PlayerState;
  error?: Error;
}

export type PlayerStateListener = (event: PlayerStateEvent) => void;
