import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { convertToV2, readRifff, decomposeRifff, composeRifff, importSharedRifff, verifyRifff, writeRifffV2 } from "../src/index.js";

test("v1 converts without changing audio and v2 extracts/recomposes", async () => {
  const original = await readFile(new URL("./house_691032e0060011eeb2e0bb8e1579f183.rifff", import.meta.url));
  const converted = convertToV2(original);
  assert.equal(readRifff(converted).header.version, 2);
  assert.deepEqual(decomposeRifff(converted).files.map(f => f.data), decomposeRifff(original).files.map(f => f.data));
  const parts = decomposeRifff(converted);
  assert.equal(verifyRifff(composeRifff(parts.metadata, parts.files)).ok, true);
});

test("shared import retains links, IDs, social metadata and only the designated cover", async () => {
  const shared = {
    type: "SharedRifff", _id: "share", doc_id: "snapshot", _rev: "remove",
    title: "Title", react_counts: { like: 8 }, comments: [{ message: "Hello" }],
    image_url: "https://cdn.example/art", other: "https://cdn.example/data",
    rifff: { image: "https://cdn.example/cover-art", type: "Rifff", _id: "snapshot", _rev: "remove", state: { playback: [{ effects: { slots: [{ current: null }] }, slot: { current: { currentLoop: "loop", on: true } } }] } },
    loops: [{ type: "Loop", _id: "loop", cdn_attachments: { audio: { url: "https://cdn.example/audio", mime: "audio/aiff" } } }],
  };
  const requests: string[] = [];
  const fetcher: typeof fetch = async (url) => {
    requests.push(String(url));
    return new Response(new Uint8Array([1, 2, 3]), { headers: { "Content-Type": String(url).endsWith("art") ? "image/png" : "application/octet-stream" } });
  };
  const bytes = await importSharedRifff(shared, { fetch: fetcher });
  assert.deepEqual(requests, ["https://cdn.example/audio", "https://cdn.example/cover-art", "https://cdn.example/art"]);
  assert.equal(verifyRifff(bytes).ok, true);
  const parsed = readRifff(bytes);
  const metadata = parsed.documents.find(d => d.type === "SharedRifff")!;
  assert.equal(metadata.doc_id, "snapshot");
  assert.equal(metadata._id, "share");
  assert.equal(metadata.image_url, shared.image_url);
  assert.deepEqual(metadata.comments, shared.comments);
  assert.equal(JSON.stringify(parsed.documents).includes('"_rev"'), false);
  assert.equal(JSON.stringify(parsed.documents).includes('"effects"'), false);
  assert.equal(shared._rev, "remove");
  const parts = decomposeRifff(bytes);
  assert.deepEqual(parts.files.map(f => f.name.split(".").at(-1)).sort(), ["aif", "png", "png"]);
  assert.equal(verifyRifff(composeRifff(parts.metadata, parts.files)).ok, true);
  await assert.rejects(importSharedRifff(shared, { fetch: fetcher, maxAssetBytes: 2 }), /limit exceeded/);
  await assert.rejects(importSharedRifff(shared, { fetch: async () => new Response(null, { status: 404 }) }), /404/);
});

test("v2 supports 16 loops and rejects 17", () => {
  const make = (count: number) => [
    ...Array.from({ length: count }, (_, i) => ({ type: "Loop", _id: `loop-${i}` })),
    { type: "Rifff", state: { playback: Array.from({ length: count }, (_, i) => ({ slot: { current: { currentLoop: `loop-${i}` } } })) } },
  ];
  assert.equal(readRifff(writeRifffV2(make(16))).loops.length, 16);
  assert.throws(() => writeRifffV2(make(17)), /at most 16/);
});

test("supplied sharedriff sample imports audio and only the RIFFF artwork", async () => {
  const shared = JSON.parse(await readFile(new URL("../../sample-data/samples/sharedriff.json", import.meta.url), "utf8"));
  const requested = new Set<string>();
  const bytes = await importSharedRifff(shared, { fetch: async (url) => {
    requested.add(String(url));
    return new Response(new TextEncoder().encode("fLaC-test"), { headers: { "Content-Type": String(url).includes("avatars") ? "image/jpeg" : "audio/flac" } });
  } });
  assert.equal(requested.size, 10);
  assert.equal(requested.has(shared.image_url), true);
  assert.equal(requested.has(shared.rifff.image), true);
  assert.equal(readRifff(bytes).loops.length, 8);
  assert.equal(decomposeRifff(bytes).files.length, 10);
  assert.equal(verifyRifff(bytes).ok, true);
});

test("all supported media extract with useful extensions", () => {
  const mimes = ["audio/aiff", "audio/wav", "audio/mpeg", "audio/aac", "audio/mp4", "audio/flac", "audio/ogg"];
  const bytes = writeRifffV2([
    ...mimes.map((mime, i) => ({ type: "Loop", _id: `loop-${i}`, cdn_attachments: { audio: { mime, data: new Uint8Array([1]) } } })),
    { type: "Rifff" },
  ]);
  assert.deepEqual(decomposeRifff(bytes).files.map(f => f.name.split(".").at(-1)), ["aif", "wav", "mp3", "aac", "m4a", "flac", "ogg"]);
});
