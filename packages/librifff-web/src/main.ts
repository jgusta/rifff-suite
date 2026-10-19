import { zipSync } from "fflate";
import {
  decomposeRifff,
  inspectRifff,
  verifyRifff,
  importSharedRifff,
} from "@rifff/librifff";
import type {
  ExtractedFile,
  RifffInspection,
  ParsedRifff,
  RifffExtractMetadata,
} from "@rifff/librifff";
import { RifffPlayer } from "@rifff/player";
import type { RifffPlaybackDocument } from "@rifff/player";
import "./style.css";

const dropZone = requireElement<HTMLElement>("drop-zone");
const fileInput = requireElement<HTMLInputElement>("file-input");
const status = requireElement<HTMLElement>("status");
const results = requireElement<HTMLElement>("results");
const artwork = document.createElement("img");
artwork.className = "riff-artwork";
artwork.hidden = true;
artwork.alt = "RIFFF artwork";
results.prepend(artwork);
let artworkUrl: string | null = null;

function clearArtwork(): void {
  artwork.hidden = true;
  artwork.removeAttribute("src");
  if (artworkUrl) URL.revokeObjectURL(artworkUrl);
  artworkUrl = null;
}

function renderArtwork(parsed: ParsedRifff): void {
  clearArtwork();
  const shared = parsed.documents.find((doc) => doc.type === "SharedRifff");
  const nested = shared?.rifff as Record<string, unknown> | undefined;
  const candidates = [shared?.image_url, shared?.image, nested?.image, parsed.rifff?.image];
  const images = parsed.attachments.filter((item) => item.data && item.attachment.mime?.startsWith("image/"));
  const selected = parsed.header.version === 2 ? images.find((item) => item.document.type === "CoverArt" && item.attachmentName === "cover") : candidates.flatMap((url) => typeof url === "string"
    ? images.filter((item) => item.attachment.url === url) : [])[0] ?? images[0];
  if (!selected?.data) return;
  artworkUrl = URL.createObjectURL(blobFromBytes(selected.data, selected.attachment.mime ?? "application/octet-stream"));
  artwork.alt = typeof shared?.title === "string" ? `Artwork for ${shared.title}` : "RIFFF artwork";
  artwork.onerror = () => { artwork.hidden = true; };
  artwork.src = artworkUrl;
  artwork.hidden = false;
}
const metadata = requireElement<HTMLElement>("metadata");
const layers = requireElement<HTMLElement>("layers");
const downloadAll = requireElement<HTMLButtonElement>("download-all");
const downloadBundle = requireElement<HTMLButtonElement>("download-bundle");
let bundleBytes: Uint8Array | null = null;
let bundleFilename = "Untitled.rifff2";
let decodedMetadata: RifffExtractMetadata | null = null;
let opening = false;
const openAnother = requireElement<HTMLButtonElement>("open-another");
const playRifff = requireElement<HTMLButtonElement>("play-rifff");
const playLabel = playRifff.querySelector<HTMLElement>(".play-label");
const playSymbol = playRifff.querySelector<HTMLElement>(".play-symbol");
const playStatus = requireElement<HTMLElement>("play-status");

let extractedFiles: ExtractedFile[] = [];
let currentBaseName = "rifff";
let currentInspection: RifffInspection | null = null;
let audioUrls: string[] = [];
let rifffPlayer: RifffPlayer | null = null;
let playbackDocument: RifffPlaybackDocument | null = null;
let audioByLoopId = new Map<string, ArrayBuffer>();
let playbackIndexByLoopId = new Map<string, number>();
let mixState: "idle" | "loading" | "playing" | "paused" = "idle";
const trackMuted = new Map<string, boolean>();

const ROOT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
const SCALE_NAMES = [
  "Major (Ionian)",
  "Dorian",
  "Phrygian",
  "Lydian",
  "Mixolydian",
  "Minor (Aeolian)",
  "Locrian",
  "Minor Pentatonic",
  "Major Pentatonic",
  "Suspended Pentatonic",
  "Blues Minor Pentatonic",
  "Blues Major Pentatonic",
  "Harmonic Minor",
  "Melodic Minor",
  "Double Harmonic",
  "Blues",
  "Whole Tone",
  "Chromatic",
] as const;

function requireElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
}

function formatDate(timestamp: number | null): string {
  if (timestamp == null) return "Unknown";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp));
}

function mappedName(values: readonly string[], index: number | null | undefined): string {
  if (index == null) return "Unknown";
  return values[index] ?? `Unknown (${index})`;
}

function cleanBaseName(name: string): string {
  return name.replace(/\.rifff$/iu, "").replace(/[^a-z0-9._-]+/giu, "-") || "rifff";
}

function escapeHtml(value: unknown): string {
  const span = document.createElement("span");
  span.textContent = String(value);
  return span.innerHTML;
}

function revokeAudioUrls(): void {
  for (const url of audioUrls) URL.revokeObjectURL(url);
  audioUrls = [];
}

function setMixerButton(state: "idle" | "loading" | "playing" | "paused"): void {
  mixState = state;
  playRifff.disabled = state === "loading" || currentInspection == null;
  playRifff.classList.toggle("is-playing", state === "playing");
  if (playLabel) playLabel.textContent = state === "loading" ? "Loading…" : state === "playing" ? "Pause" : state === "paused" ? "Resume" : "Play";
  if (playSymbol) playSymbol.textContent = state === "playing" ? "‖" : "▶";
}

function stopRifff(message = "RIFFF stopped."): void {
  rifffPlayer?.stop();
  setMixerButton("idle");
  if (currentInspection) playStatus.textContent = message;
}

function audioBufferCopy(data: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return copy.buffer;
}

async function startRifff(): Promise<void> {
  if (!currentInspection || !playbackDocument) return;
  if (playbackDocument.loops.length === 0) {
    playStatus.textContent = "This RIFFF has no playable audio layers.";
    return;
  }

  setMixerButton("loading");
  playStatus.textContent = `Preparing ${playbackDocument.loops.length} synchronized layer${playbackDocument.loops.length === 1 ? "" : "s"}…`;
  try {
    for (const player of layers.querySelectorAll<HTMLAudioElement>("audio")) {
      player.pause();
      player.currentTime = 0;
    }
    rifffPlayer ??= new RifffPlayer({
      resolveAudio: async (loop) => {
        const data = audioByLoopId.get(loop._id);
        if (!data) throw new Error(`Missing embedded audio for loop ${loop._id}.`);
        return data.slice(0);
      },
    });
    await rifffPlayer.load(playbackDocument);
    for (const [loopId, muted] of trackMuted) {
      const index = playbackIndexByLoopId.get(loopId);
      if (index != null) rifffPlayer.setMuted(index, muted);
    }
    await rifffPlayer.play();
    setMixerButton("playing");
    updatePlaybackStatus();
  } catch (error: unknown) {
    stopRifff("");
    playStatus.textContent = error instanceof Error ? `Could not play the RIFFF: ${error.message}` : "Could not play the RIFFF.";
  }
}

function updatePlaybackStatus(): void {
  const available = currentInspection?.loops.filter(
    (loop): loop is typeof loop & { id: string } => loop.id != null && extractedFiles.some((file) => file.loopId === loop.id),
  ) ?? [];
  const audible = available.filter((loop) => !trackMuted.get(loop.id)).length;
  const action = mixState === "playing" ? "Playing" : mixState === "paused" ? "Paused" : "Ready with";
  playStatus.textContent = `${action} ${audible} of ${available.length} layer${available.length === 1 ? "" : "s"}${mixState === "playing" ? " in sync." : "."}`;
}

function setTrackMuted(loopId: string, muted: boolean): void {
  trackMuted.set(loopId, muted);
  const index = playbackIndexByLoopId.get(loopId);
  if (rifffPlayer && index != null && rifffPlayer.state !== "empty") rifffPlayer.setMuted(index, muted);
  const button = layers.querySelector<HTMLButtonElement>(`[data-mute-id="${CSS.escape(loopId)}"]`);
  const card = button?.closest<HTMLElement>(".layer-card");
  const state = card?.querySelector<HTMLElement>(".layer-state");
  if (button) {
    button.classList.toggle("is-muted", muted);
    button.setAttribute("aria-pressed", String(muted));
    button.textContent = muted ? "Unmute" : "Mute";
  }
  card?.classList.toggle("is-on", !muted);
  card?.classList.toggle("is-off", muted);
  if (state) state.innerHTML = `<i></i>${muted ? "muted" : "audible"}`;
  updatePlaybackStatus();
}

function blobFromBytes(data: Uint8Array, mime: string): Blob {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return new Blob([copy.buffer], { type: mime });
}

function createDownload(data: Uint8Array, name: string, mime: string): void {
  const blob = blobFromBytes(data, mime);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function buildSlots(inspection: RifffInspection): Array<RifffInspection["loops"][number] | null> {
  const limit = inspection.header.version === 2 ? 16 : 8;
  const slots: Array<RifffInspection["loops"][number] | null> = Array.from({ length: limit }, () => null);
  const unplaced: RifffInspection["loops"] = [];
  for (const loop of inspection.loops) {
    if (loop.layer != null && loop.layer >= 1 && loop.layer <= limit && slots[loop.layer - 1] == null) {
      slots[loop.layer - 1] = loop;
    } else {
      unplaced.push(loop);
    }
  }
  for (const loop of unplaced) {
    const emptyIndex = slots.findIndex((slot) => slot == null);
    if (emptyIndex >= 0) slots[emptyIndex] = loop;
  }
  return slots;
}

function renderMetadata(inspection: RifffInspection, fileSize: number): void {
  const items = [
    ["Creator", inspection.rifff?.userName ?? "Unknown"],
    ["Tempo", inspection.rifff?.bpm == null ? "Unknown" : `${inspection.rifff.bpm.toFixed(4)} BPM`],
    ["Key", mappedName(ROOT_NAMES, inspection.rifff?.root)],
    ["Scale", mappedName(SCALE_NAMES, inspection.rifff?.scale)],
    ["Created", formatDate(inspection.rifff?.created ?? null)],
    ["Audio layers", `${inspection.loops.length} / ${inspection.header.version === 2 ? 16 : 8}`],
    ["Bundle size", formatBytes(fileSize)],
    ["App version", inspection.header.appVersion],
  ];
  metadata.innerHTML = items.map(([label, value]) => `
    <div class="metadata-item">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `).join("");
}

function renderLayers(inspection: RifffInspection): void {
  revokeAudioUrls();
  trackMuted.clear();
  for (const loop of inspection.loops) {
    if (loop.id != null) trackMuted.set(loop.id, !loop.on);
  }
  const fileByLoopId = new Map(extractedFiles.map((file) => [file.loopId, file]));
  layers.innerHTML = buildSlots(inspection).map((loop, index) => {
    if (!loop) {
      return `
        <article class="layer-card layer-empty">
          <div class="layer-number">${String(index + 1).padStart(2, "0")}</div>
          <div class="empty-mark" aria-hidden="true">—</div>
          <p>Empty layer</p>
        </article>
      `;
    }
    const audioFile = fileByLoopId.get(loop.id);
    if (!audioFile || loop.id == null) return "";
    const url = URL.createObjectURL(blobFromBytes(audioFile.data, audioFile.mime ?? "audio/ogg"));
    audioUrls.push(url);
    const stateClass = loop.on ? "is-on" : "is-off";
    return `
      <article class="layer-card ${stateClass}">
        <div class="layer-topline">
          <span class="layer-number">${String(index + 1).padStart(2, "0")}</span>
          <span class="layer-state"><i></i>${loop.on ? "active" : "muted"}</span>
        </div>
        <h3>${escapeHtml(loop.preset || "Untitled loop")}</h3>
        <p class="layer-creator">by ${escapeHtml(loop.creator || "unknown")}</p>
        <button class="track-mute${loop.on ? "" : " is-muted"}" type="button" data-mute-id="${escapeHtml(loop.id)}" aria-pressed="${String(!loop.on)}">
          <span aria-hidden="true">${loop.on ? "●" : "○"}</span> ${loop.on ? "Mute" : "Unmute"}
        </button>
        <dl class="layer-details">
          <div><dt>Size</dt><dd>${formatBytes(loop.audioBytes)}</dd></div>
          <div><dt>Rate</dt><dd>${loop.sampleRate == null ? "—" : `${loop.sampleRate / 1000} kHz`}</dd></div>
          <div><dt>Length</dt><dd>${loop.length16ths == null ? "—" : `${loop.length16ths} / 16`}</dd></div>
          <div><dt>Gain</dt><dd>${loop.gain == null ? "—" : loop.gain.toFixed(2)}</dd></div>
        </dl>
        <button class="download-one" type="button" data-download="${escapeHtml(audioFile.name)}">
          Download ${escapeHtml(audioFile.name)}
        </button>
      </article>
    `;
  }).join("");

  for (const button of layers.querySelectorAll<HTMLButtonElement>("[data-download]")) {
    button.addEventListener("click", () => {
      const name = button.dataset.download;
      const file = extractedFiles.find((candidate) => candidate.name === name);
      if (file) createDownload(file.data, file.name, file.mime ?? "application/octet-stream");
    });
  }
  for (const button of layers.querySelectorAll<HTMLButtonElement>("[data-mute-id]")) {
    button.addEventListener("click", () => {
      const loopId = button.dataset.muteId;
      if (loopId) setTrackMuted(loopId, !trackMuted.get(loopId));
    });
  }
}

async function openRifff(file: File): Promise<void> {
  if (opening) return;
  opening = true;
  clearArtwork();
  bundleBytes = null;
  results.hidden = true;
  stopRifff("");
  if (rifffPlayer) {
    await rifffPlayer.dispose();
    rifffPlayer = null;
  }
  status.textContent = "Opening bundle…";
  dropZone.classList.add("is-loading");
  try {
    const isJson = /\.json$/iu.test(file.name) || file.type === "application/json";
    let bytes: Uint8Array;
    if (isJson) {
      const shared: unknown = JSON.parse(await file.text());
      if (!shared || typeof shared !== "object" || Array.isArray(shared)) throw new Error("Expected a shared RIFFF JSON object.");
      let fetched = 0;
      status.textContent = "Retrieving linked files from the CDN…";
      bytes = await importSharedRifff(shared as Record<string, unknown>, {
        fetch: async (url, options) => {
          status.textContent = `Retrieving linked file ${++fetched}…`;
          try {
            return await fetch(url, options);
          } catch (error) {
            throw new Error("Could not retrieve this CDN file. Check your connection; the CDN must allow browser access (CORS).", { cause: error });
          }
        },
      });
    } else {
      bytes = new Uint8Array(await file.arrayBuffer());
    }
    const verification = verifyRifff(bytes);
    if (!verification.ok) throw new Error(verification.errors.join("; "));
    const decomposed = decomposeRifff(bytes);
    const inspection = inspectRifff(bytes);
    extractedFiles = decomposed.files;
    decodedMetadata = decomposed.metadata;
    currentInspection = inspection;
    const fileByLoopId = new Map(extractedFiles.filter((item): item is typeof item & { loopId: string } => item.loopId != null).map((item) => [item.loopId, item]));
    const playableLoops = inspection.loops.filter((loop): loop is typeof loop & { id: string } => loop.id != null && fileByLoopId.has(loop.id));
    const bps = (inspection.rifff?.bpm ?? 120) / 60;
    playbackIndexByLoopId = new Map(playableLoops.map((loop, index) => [loop.id, index]));
    audioByLoopId = new Map(playableLoops.map((loop) => [loop.id, audioBufferCopy(fileByLoopId.get(loop.id)!.data)]));
    playbackDocument = {
      rifff: {
        state: {
          bps,
          playback: playableLoops.map((loop) => ({
            slot: {
              current: {
                currentLoop: loop.id,
                gain: loop.gain ?? 1,
                on: loop.on !== false,
              },
            },
          })),
        },
      },
      loops: playableLoops.map((loop) => ({
        _id: loop.id,
        bps,
        cdn_attachments: {},
      })),
    };
    bundleBytes = bytes;
    downloadBundle.textContent = isJson ? "Download v2 RIFFF" : "Download RIFFF";
    currentBaseName = cleanBaseName(file.name.replace(/\.json$/iu, ""));
    const shared = decomposed.parsed.documents.find((doc) => doc.type === "SharedRifff");
    const title = [shared?.title, decomposed.parsed.rifff?.title].find(
      (value): value is string => typeof value === "string" && value.trim().length > 0,
    );
    const displayTitle = title ?? file.name.replace(/\.(rifff2?|json)$/iu, "");
    requireElement<HTMLElement>("results-title").textContent = displayTitle;
    const creator = [shared?.user, inspection.rifff?.userName].find(
      (value): value is string => typeof value === "string" && value.trim().length > 0,
    ) ?? "Unknown creator";
    const timestamp = inspection.rifff?.created ?? shared?.action_timestamp;
    const date = typeof timestamp === "number" && Number.isFinite(timestamp)
      ? new Date(timestamp) : null;
    const dateLabel = date && Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : "Unknown date";
    const safePart = (value: string): string => value.replace(/[<>:"/\\|?*\u0000-\u001f]/gu, "-").replace(/[. ]+$/u, "").trim() || "Untitled";
    const bpm = inspection.rifff?.bpm;
    const tempo = bpm != null && Number.isFinite(bpm) ? `${bpm.toFixed(4)} BPM` : "Unknown BPM";
    currentBaseName = `${safePart(creator)} - ${dateLabel} - ${safePart(displayTitle)} - ${tempo}`;
    bundleFilename = `${currentBaseName}.${inspection.header.version === 2 ? "rifff2" : "rifff"}`;
    renderMetadata(inspection, bytes.byteLength);
    renderLayers(inspection);
    renderArtwork(decomposed.parsed);
    setMixerButton("idle");
    playStatus.textContent = `${inspection.loops.filter((loop) => loop.on).length} active layer${inspection.loops.filter((loop) => loop.on).length === 1 ? "" : "s"} ready to play.`;
    results.hidden = false;
    status.textContent = verification.warnings.length > 0
      ? `Opened with ${verification.warnings.length} warning${verification.warnings.length === 1 ? "" : "s"}.`
      : isJson ? "V2 RIFFF created. Use Download v2 RIFFF to save the complete bundle." : "Bundle decoded successfully.";
    results.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error: unknown) {
    currentInspection = null;
    setMixerButton("idle");
    results.hidden = true;
    status.textContent = error instanceof Error ? error.message : "Could not open this file.";
    status.classList.add("is-error");
  } finally {
    opening = false;
    fileInput.value = "";
    dropZone.classList.remove("is-loading");
  }
}

function takeFirstFile(files: FileList | null): void {
  const file = files?.item(0);
  if (!file) return;
  status.classList.remove("is-error");
  void openRifff(file);
}

dropZone.addEventListener("click", () => fileInput.click());
dropZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropZone.classList.add("is-dragging");
});
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("is-dragging"));
dropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  dropZone.classList.remove("is-dragging");
  takeFirstFile(event.dataTransfer?.files ?? null);
});
fileInput.addEventListener("change", () => takeFirstFile(fileInput.files));
openAnother.addEventListener("click", () => fileInput.click());
playRifff.addEventListener("click", () => {
  if (mixState === "playing") {
    rifffPlayer?.pause();
    setMixerButton("paused");
    updatePlaybackStatus();
  } else if (mixState === "paused") {
    void rifffPlayer?.play().then(() => {
      setMixerButton("playing");
      updatePlaybackStatus();
    });
  } else {
    void startRifff();
  }
});
downloadAll.addEventListener("click", () => {
  if (!decodedMetadata) return;
  const archive = zipSync(
    {
      ...Object.fromEntries(extractedFiles.map((file) => [file.name, file.data])),
      "metadata.json": new TextEncoder().encode(JSON.stringify(decodedMetadata, null, 2)),
    },
    { level: 0 },
  );
  createDownload(archive, `${currentBaseName}.zip`, "application/zip");
});
downloadBundle.addEventListener("click", () => {
  if (bundleBytes) createDownload(bundleBytes, bundleFilename, "application/octet-stream");
});
setMixerButton("idle");
window.addEventListener("beforeunload", () => {
  clearArtwork();
  stopRifff("");
  revokeAudioUrls();
  void rifffPlayer?.dispose();
});
