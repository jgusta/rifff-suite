import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import test from "node:test";
import {
  composeRifff,
  decomposeRifff,
  inspectRifff,
  md5Hex,
  readRifff,
  verifyRifff,
} from "../src/index.js";

const execFileAsync = promisify(execFile);
const fixtureDirectory = import.meta.dirname;
const fixtureNames = (await readdir(fixtureDirectory)).filter((name) => name.endsWith(".rifff")).sort();

test("MD5 implementation matches standard vectors", () => {
  assert.equal(md5Hex(new TextEncoder().encode("")), "d41d8cd98f00b204e9800998ecf8427e");
  assert.equal(md5Hex(new TextEncoder().encode("abc")), "900150983cd24fb0d6963f7d28e17f72");
});

test("all supplied fixtures decode and validate", async (t) => {
  assert.equal(fixtureNames.length, 7);
  for (const name of fixtureNames) {
    await t.test(name, async () => {
      const bytes = await readFile(path.join(fixtureDirectory, name));
      const parsed = readRifff(bytes);
      assert.equal(parsed.header.magic, "NDLS");
      assert.equal(parsed.header.version, 1);
      assert.ok(parsed.loops.length === 1 || parsed.loops.length === 8);
      assert.equal(parsed.attachments.length, parsed.loops.length);
      assert.ok(parsed.attachments.every(({ data }) => data != null && Buffer.from(data.subarray(0, 4)).toString("ascii") === "OggS"));
      assert.deepEqual(verifyRifff(bytes).errors, []);
    });
  }
});

test("decomposed metadata and audio compose into a valid semantic round trip", async () => {
  const source = await readFile(path.join(fixtureDirectory, "house_691032e0060011eeb2e0bb8e1579f183.rifff"));
  const extracted = decomposeRifff(source);
  assert.equal(extracted.files.length, 8);
  const rebuilt = composeRifff(extracted.metadata, extracted.files);
  const before = inspectRifff(source);
  const after = inspectRifff(rebuilt);
  assert.deepEqual(after, before);
  assert.equal(verifyRifff(rebuilt).ok, true);
  assert.deepEqual(readRifff(rebuilt).header, readRifff(source).header);
});

test("CLI extracts, creates, and verifies", async () => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "rifff-format-"));
  const source = path.join(fixtureDirectory, "disco_ea70fe10060911eebe10f06cc2a0e0b2.rifff");
  const extracted = path.join(temporary, "bundle");
  const rebuilt = path.join(temporary, "rebuilt.rifff");
  const cli = path.resolve(fixtureDirectory, "..", "dist", "bin", "rifff.js");
  await execFileAsync(process.execPath, [cli, "extract", source, extracted]);
  await execFileAsync(process.execPath, [cli, "create", extracted, rebuilt]);
  const { stdout } = await execFileAsync(process.execPath, [cli, "verify", rebuilt, "--json"]);
  assert.equal(JSON.parse(stdout).ok, true);
});

test("invalid magic is rejected clearly", () => {
  assert.throws(() => readRifff(new Uint8Array(64)), /Invalid RIFFF magic/u);
});
