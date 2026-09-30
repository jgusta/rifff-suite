import type { CdnAttachmentData } from "@rifff/endlesss";
import type {
  EndlesssLoop,
  EndlesssRifff,
  PlayerState,
  PlayerStateEvent,
  PlayerStateListener,
  PlayerTrack,
  RifffPlaybackInput,
  RifffPlayerOptions,
} from "./types.js";

interface LoadedTrack {
  index: number;
  loop: EndlesssLoop;
  gain: number;
  playbackRate: number;
  buffer: AudioBuffer;
  gainNode: GainNode;
  source: AudioBufferSourceNode | null;
  muted: boolean;
}

function playbackDocument(input: RifffPlaybackInput): { rifff: EndlesssRifff; loops: EndlesssLoop[] } {
  return { rifff: input.rifff, loops: input.loops };
}

function audioAttachment(loop: EndlesssLoop): CdnAttachmentData | undefined {
  return loop.cdn_attachments.flacAudio ?? loop.cdn_attachments.oggAudio;
}

function copyArrayBuffer(value: ArrayBuffer): ArrayBuffer {
  return value.slice(0);
}

export class RifffPlayer {
  readonly audioContext: AudioContext;

  #state: PlayerState = "empty";
  #fetch: typeof globalThis.fetch;
  #resolveAudio: (loop: EndlesssLoop) => Promise<ArrayBuffer>;
  #ownsAudioContext: boolean;
  #startDelay: number;
  #listeners = new Set<PlayerStateListener>();
  #tracks: LoadedTrack[] = [];
  #loadGeneration = 0;
  #startedAt = 0;
  #pausedAt = 0;

  constructor(options: RifffPlayerOptions = {}) {
    const AudioContextConstructor = globalThis.AudioContext;
    if (!options.audioContext && !AudioContextConstructor) {
      throw new Error("Web Audio is not available in this environment.");
    }
    this.audioContext = options.audioContext ?? new AudioContextConstructor();
    this.#ownsAudioContext = options.audioContext == null;
    this.#fetch = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.#resolveAudio = options.resolveAudio ?? ((loop) => this.#fetchAudio(loop));
    this.#startDelay = options.startDelay ?? 0.05;
  }

  get state(): PlayerState {
    return this.#state;
  }

  get currentTime(): number {
    return this.#state === "playing"
      ? Math.max(0, this.audioContext.currentTime - this.#startedAt)
      : this.#pausedAt;
  }

  get tracks(): readonly PlayerTrack[] {
    return this.#tracks.map(({ index, loop, gain, playbackRate, muted }) => ({
      index,
      loop,
      gain,
      playbackRate,
      muted,
    }));
  }

  onStateChange(listener: PlayerStateListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  async load(input: RifffPlaybackInput): Promise<void> {
    this.#assertUsable();
    const generation = ++this.#loadGeneration;
    this.stop();
    this.#disconnectTracks();
    this.#setState("loading");
    const { rifff, loops } = playbackDocument(input);
    const loopsById = new Map(loops.map((loop) => [loop._id, loop]));
    const targetBps = rifff.state.bps;

    try {
      const loaded = await Promise.all(rifff.state.playback.map(async (track, index): Promise<LoadedTrack | null> => {
        const looper = track.slot.current;
        if (!looper?.on) return null;
        const loop = loopsById.get(looper.currentLoop);
        if (!loop) throw new Error(`Missing loop ${looper.currentLoop} for track ${index + 1}.`);
        const buffer = await this.audioContext.decodeAudioData(copyArrayBuffer(await this.#resolveAudio(loop)));
        const gainNode = this.audioContext.createGain();
        const gain = looper.gain;
        gainNode.gain.value = gain;
        gainNode.connect(this.audioContext.destination);
        return {
          index,
          loop,
          gain,
          playbackRate: loop.bps > 0 ? targetBps / loop.bps : 1,
          buffer,
          gainNode,
          source: null,
          muted: false,
        };
      }));
      if (generation !== this.#loadGeneration) return;
      this.#tracks = loaded.filter((track): track is LoadedTrack => track != null);
      this.#pausedAt = 0;
      this.#setState("ready");
    } catch (cause) {
      if (generation !== this.#loadGeneration) return;
      this.#disconnectTracks();
      const error = cause instanceof Error ? cause : new Error(String(cause));
      this.#setState("empty", error);
      throw error;
    }
  }

  async play(): Promise<void> {
    this.#assertUsable();
    if (this.#state === "playing") return;
    if (this.#state !== "ready" && this.#state !== "paused") {
      throw new Error("Load a RIFFF before starting playback.");
    }
    await this.audioContext.resume();
    const startAt = this.audioContext.currentTime + this.#startDelay;
    const elapsed = this.#pausedAt;
    for (const track of this.#tracks) {
      const source = this.audioContext.createBufferSource();
      source.buffer = track.buffer;
      source.loop = true;
      source.playbackRate.value = track.playbackRate;
      source.connect(track.gainNode);
      track.source = source;
      const offset = (elapsed * track.playbackRate) % track.buffer.duration;
      source.start(startAt, offset);
    }
    this.#startedAt = startAt - elapsed;
    this.#setState("playing");
  }

  pause(): void {
    if (this.#state !== "playing") return;
    this.#pausedAt = this.currentTime;
    this.#stopSources();
    this.#setState("paused");
  }

  stop(): void {
    if (this.#state === "disposed") return;
    this.#stopSources();
    this.#pausedAt = 0;
    if (this.#tracks.length > 0) this.#setState("ready");
  }

  setMuted(index: number, muted: boolean): void {
    const track = this.#tracks.find((candidate) => candidate.index === index);
    if (!track) throw new RangeError(`No playable track exists at index ${index}.`);
    track.muted = muted;
    const now = this.audioContext.currentTime;
    track.gainNode.gain.cancelScheduledValues(now);
    track.gainNode.gain.setTargetAtTime(muted ? 0 : track.gain, now, 0.008);
  }

  async dispose(): Promise<void> {
    if (this.#state === "disposed") return;
    this.#loadGeneration += 1;
    this.#stopSources();
    this.#disconnectTracks();
    if (this.#ownsAudioContext) await this.audioContext.close();
    this.#setState("disposed");
    this.#listeners.clear();
  }

  async #fetchAudio(loop: EndlesssLoop): Promise<ArrayBuffer> {
    const attachment = audioAttachment(loop);
    const url = attachment?.url ?? loop.bufferURL;
    if (!url) throw new Error(`Loop ${loop._id} has no playable audio URL.`);
    const response = await this.#fetch(url);
    if (!response.ok) throw new Error(`Could not fetch loop ${loop._id}: ${response.status} ${response.statusText}`.trim());
    return response.arrayBuffer();
  }

  #stopSources(): void {
    for (const track of this.#tracks) {
      if (!track.source) continue;
      try {
        track.source.stop();
      } catch {
        // AudioBufferSourceNode is one-shot and may already be stopped.
      }
      track.source.disconnect();
      track.source = null;
    }
  }

  #disconnectTracks(): void {
    this.#stopSources();
    for (const track of this.#tracks) track.gainNode.disconnect();
    this.#tracks = [];
  }

  #assertUsable(): void {
    if (this.#state === "disposed") throw new Error("This RIFFF player has been disposed.");
  }

  #setState(state: PlayerState, error?: Error): void {
    this.#state = state;
    const event: PlayerStateEvent = error ? { state, error } : { state };
    for (const listener of this.#listeners) listener(event);
  }
}
