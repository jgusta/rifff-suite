import allJamData from "@rifff/sample-data/alljamdata.json" with { type: "json" }
import assert from "node:assert/strict"
import bulkdocs from "@rifff/sample-data/bulkdocs.json" with { type: "json" }
import charts from "@rifff/sample-data/charts.json" with { type: "json" }
import docRifff from "@rifff/sample-data/docriff.json" with { type: "json" }
import loopSample from "@rifff/sample-data/loop.json" with { type: "json" }
import more from "@rifff/sample-data/more.json" with { type: "json" }
import rifffSample from "@rifff/sample-data/rifff.json" with { type: "json" }
import sharedRiffSample from "@rifff/sample-data/sharedriff.json" with { type: "json" }
import testdata from "@rifff/sample-data/testdata.json" with { type: "json" }
import webRiff from "@rifff/sample-data/webriff.json" with { type: "json" }
import * as z from "zod"
import {
  deserializeEndlesssApiDocumentJson,
  deserializeJson,
  deserializeLoopJson,
  deserializeRifffJson,
  deserializeSharedRifffJson,
  JsonDeserializeError,
  JsonValidationError,
} from "../src/deserialize.js"
import { schemaForDocument } from "../src/document.js"
import { describeDocumentTypeHierarchy } from "../src/documentHierarchy.js"
import { Loop, Rifff, SharedRifff } from "../src/documents/mod.js"
import { CdnAttachmentsSchema } from "../src/schemas/cdnAttach.js"
import { LoopSchema } from "../src/schemas/loop.js"
import { RifffSchema } from "../src/schemas/rifff.js"
import { SharedRifffSchema } from "../src/schemas/sharedRifff.js"

type SchemaCase = {
  name: string
  schema: z.ZodType
  data: unknown
}



const cases: SchemaCase[] = [
  { name: "loop.json", schema: LoopSchema, data: loopSample },
  { name: "loop.json cdn_attachments", schema: CdnAttachmentsSchema, data: loopSample.cdn_attachments },
  { name: "rifff.json", schema: RifffSchema, data: rifffSample },
  { name: "sharedriff.json", schema: SharedRifffSchema, data: sharedRiffSample },
  { name: "sharedriff.json cdn_attachments", schema: CdnAttachmentsSchema, data: sharedRiffSample.cdn_attachments },
  { name: "testdata.json", schema: RifffSchema, data: testdata },
  { name: "docrifff.json doc", schema: RifffSchema, data: docRifff.doc },
]

const addRecognizedDocuments = (sampleName: string, value: unknown, path = ""): void => {
  const schema = schemaForDocument(value)
  if (schema) {
    cases.push({
      name: `${sampleName}${path ? ` ${path}` : ""}`,
      schema,
      data: value,
    })
  }

  if (!value || typeof value !== "object") {
    return
  }

  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      addRecognizedDocuments(sampleName, item, `${path}[${index}]`)
    }
    return
  }

  for (const [key, child] of Object.entries(value)) {
    addRecognizedDocuments(sampleName, child, path ? `${path}.${key}` : key)
  }
}

const wrappedSamples: Array<[string, unknown]> = [
  ["bulkdocs.json", bulkdocs],
  ["charts.json", charts],
  ["more.json", more],
  ["webriff.json", webRiff],
  ["alljamdata.json", allJamData],
]

for (const [sampleName, sample] of wrappedSamples) {
  addRecognizedDocuments(sampleName, sample)
}

let failed = 0
let passed = 0
const passedBySample = new Map<string, number>()

const sampleNameForCase = (name: string): string => {
  return name.split(" ")[0] ?? name
}

for (const testCase of cases) {
  const result = testCase.schema.safeParse(testCase.data)

  if (result.success) {
    passed += 1
    const sampleName = sampleNameForCase(testCase.name)
    passedBySample.set(sampleName, (passedBySample.get(sampleName) ?? 0) + 1)
    continue
  }

  failed += 1
  console.error(`not ok ${testCase.name}`)
  console.error(z.prettifyError(result.error))
}

const expectPass = (name: string, test: () => unknown): void => {
  try {
    test()
    passed += 1
    console.log(`ok ${name}`)
  } catch (error) {
    failed += 1
    console.error(`not ok ${name}`)
    console.error(error)
  }
}

const expectThrow = (
  name: string,
  test: () => unknown,
  expectedError: new (...args: never[]) => Error,
): void => {
  try {
    test()
    failed += 1
    console.error(`not ok ${name}`)
    console.error(`Expected ${expectedError.name}`)
  } catch (error) {
    if (error instanceof expectedError) {
      passed += 1
      console.log(`ok ${name}`)
      return
    }

    failed += 1
    console.error(`not ok ${name}`)
    console.error(error)
  }
}

expectPass("deserializeLoopJson parses loop JSON", () =>
  deserializeLoopJson(JSON.stringify(loopSample))
)
expectPass("deserializeRifffJson parses rifff JSON", () =>
  deserializeRifffJson(JSON.stringify(rifffSample))
)
expectPass("deserializeSharedRifffJson parses shared rifff JSON", () =>
  deserializeSharedRifffJson(JSON.stringify(sharedRiffSample))
)
expectPass("deserializeEndlesssApiDocumentJson dispatches by type", () =>
  deserializeEndlesssApiDocumentJson(JSON.stringify(sharedRiffSample))
)
expectPass("deserializeJson parses with provided schema", () =>
  deserializeJson(JSON.stringify(loopSample.cdn_attachments), CdnAttachmentsSchema)
)
expectThrow("deserializeJson throws on invalid JSON", () =>
  deserializeLoopJson("{bad json")
, JsonDeserializeError)
expectThrow("deserializeJson throws on schema mismatch", () =>
  deserializeLoopJson(JSON.stringify({ type: "Rifff" }))
, JsonValidationError)

expectPass("describeDocumentTypeHierarchy outputs Loop hierarchy", () => {
  assert.equal(
    describeDocumentTypeHierarchy(loopSample),
    [
      "Loop",
      "  $.cdn_attachments: CdnAttachments",
      "    $.cdn_attachments.*: CdnAttachment",
    ].join("\n"),
  )
})

expectPass("describeDocumentTypeHierarchy outputs Rifff hierarchy", () => {
  assert.equal(
    describeDocumentTypeHierarchy(rifffSample),
    [
      "Rifff",
      "  $.state: RifffState",
      "    $.state.playback: RifffTrack[]",
      "      $.state.playback[].effects.slots: DspSlot[]",
      "      $.state.playback[].slot: LooperSlot",
      "        $.state.playback[].slot.current: Looper",
    ].join("\n"),
  )
})

expectPass("describeDocumentTypeHierarchy outputs SharedRifff hierarchy", () => {
  assert.equal(
    describeDocumentTypeHierarchy(sharedRiffSample),
    [
      "SharedRifff",
      "  $.cdn_attachments: CdnAttachments",
      "    $.cdn_attachments.*: CdnAttachment",
      "  $.comments: SharedRifffComment[]",
      "  $.react_counts: ReactionCounts",
      "  $.rifff: Rifff",
      "    $.rifff.state: RifffState",
      "      $.rifff.state.playback: RifffTrack[]",
      "        $.rifff.state.playback[].effects.slots: DspSlot[]",
      "        $.rifff.state.playback[].slot: LooperSlot",
      "          $.rifff.state.playback[].slot.current: Looper",
      "  $.loops: Loop[]",
      "    $.loops[].cdn_attachments: CdnAttachments",
      "      $.loops[].cdn_attachments.*: CdnAttachment",
    ].join("\n"),
  )
})

expectPass("Loop model exposes computed values", () => {
  const loop = Loop.parse(loopSample)

  assert.equal(loop.id, loopSample._id)
  assert.equal(loop.lengthInBeats, loopSample.length16ths / 4)
  assert.equal(loop.durationSeconds, loopSample.length / loopSample.sampleRate)
  assert.equal(loop.audioUrl, loopSample.cdn_attachments.flacAudio?.url)
})

expectPass("Rifff model exposes loop state", () => {
  const rifff = Rifff.parse(rifffSample)

  assert.equal(rifff.id, rifffSample._id)
  assert.equal(rifff.trackCount, rifffSample.state.playback.length)
  assert.deepEqual(
    rifff.loopIds,
    rifffSample.state.playback.map((track) => track.slot.current?.currentLoop),
  )
})

expectPass("SharedRifff model wraps nested documents", () => {
  const sharedRifff = SharedRifff.parse(sharedRiffSample)

  assert.equal(sharedRifff.id, sharedRiffSample._id)
  assert.equal(sharedRifff.rifff.id, sharedRiffSample.rifff._id)
  assert.equal(sharedRifff.loops.length, sharedRiffSample.loops.length)
  assert.equal(sharedRifff.likeCount, sharedRiffSample.react_counts.like ?? 0)
})

if (failed > 0) {
  throw new Error(`${failed} schema test${failed === 1 ? "" : "s"} failed`)
}

for (const [sampleName, count] of passedBySample.entries()) {
  console.log(`ok ${sampleName}: ${count} schema sample${count === 1 ? "" : "s"}`)
}

console.log(`Parsed ${passed} schema and deserializer samples`)
