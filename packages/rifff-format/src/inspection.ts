import { readRifff } from "./codec.js";
import { headerToJSON } from "./header.js";
import type { BinaryInput, RifffInspection, PlaybackCurrent, AudioAttachment } from "./types.js";

/** Produce a compact, display-oriented summary. */
export function inspectRifff(input: BinaryInput): RifffInspection {
  const parsed = readRifff(input);
  const playback = parsed.rifff?.state?.playback ?? [];
  const layerById = new Map<string | undefined, PlaybackCurrent & { index: number }>(
    playback.map((layer, index) => [layer.slot?.current?.currentLoop, { index: index + 1, ...layer.slot?.current }]),
  );
  return {
    header: headerToJSON(parsed.header),
    rifff: parsed.rifff == null ? null : {
      id: parsed.rifff._id ?? null,
      userName: parsed.rifff.userName ?? null,
      created: parsed.rifff.created ?? null,
      bpm: typeof parsed.rifff.state?.bps === "number" ? parsed.rifff.state.bps * 60 : null,
      barLength: parsed.rifff.state?.barLength ?? null,
      root: parsed.rifff.root ?? null,
      scale: parsed.rifff.scale ?? null,
    },
    loops: parsed.loops.map((loop) => {
      const attachment = Object.values(loop.cdn_attachments ?? {}).find(
        (item): item is AudioAttachment => item?.data instanceof Uint8Array,
      );
      const layer = layerById.get(loop._id);
      return {
        id: loop._id ?? null,
        layer: layer?.index ?? null,
        on: layer?.on == null ? null : Boolean(layer.on),
        gain: layer?.gain ?? null,
        creator: loop.creatorUserName ?? null,
        preset: loop.presetName ?? null,
        sampleRate: loop.sampleRate ?? null,
        length16ths: loop.length16ths ?? null,
        mime: attachment?.mime ?? null,
        audioBytes: attachment?.data?.length ?? 0,
      };
    }),
  };
}
