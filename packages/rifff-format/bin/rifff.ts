#!/usr/bin/env node

import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import {
  composeRifff,
  decomposeRifff,
  inspectRifff,
  verifyRifff,
  convertToV2,
  importSharedRifff,
} from "../src/index.js";
import type { RifffExtractMetadata } from "../src/index.js";

const usage = `Usage:
  rifff inspect <file.rifff> [--json]
  rifff verify  <file.rifff> [--json]
  rifff extract <file.rifff> [output-directory]
  rifff create  <input-directory> <output.rifff>
  rifff convert <input.rifff> <output-v2.rifff>
  rifff import-shared <sharedriff.json> <output-v2.rifff>

extract writes metadata.json plus one file per embedded attachment.
create expects that same directory layout and refreshes attachment length/MD5.`;

function fail(message: string, code = 1): void {
  console.error(`rifff: ${message}`);
  process.exitCode = code;
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

async function assertNewPath(target: string): Promise<void> {
  try {
    await stat(target);
  } catch (error: unknown) {
    if (!(error instanceof Error) || !("code" in error)) throw error;
    if (error.code === "ENOENT") return;
    throw error;
  }
  throw new Error(`${target} already exists`);
}

function formatDate(timestamp: number | null | undefined): string {
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return "unknown";
  return new Date(timestamp).toISOString();
}

function printInspection(summary: ReturnType<typeof inspectRifff>): void {
  console.log(`RIFFF ${summary.rifff?.id ?? "(no id)"}`);
  console.log(`  envelope: v${summary.header.version}, app ${summary.header.appVersion}`);
  console.log(`  creator:  ${summary.rifff?.userName ?? "unknown"}`);
  console.log(`  created:  ${formatDate(summary.rifff?.created)}`);
  console.log(`  tempo:    ${summary.rifff?.bpm ?? "unknown"} BPM`);
  console.log(`  loops:    ${summary.loops.length}`);
  for (const loop of summary.loops) {
    const state = loop.layer == null ? "unassigned" : `layer ${loop.layer}, ${loop.on ? "on" : "off"}`;
    console.log(`    ${loop.id}  ${state}  ${loop.audioBytes} bytes  ${loop.preset || "(no preset)"}`);
  }
}

async function inspectCommand(args: string[]): Promise<void> {
  const file = args.find((arg) => !arg.startsWith("--"));
  if (!file) throw new Error("inspect requires a .rifff file");
  const summary = inspectRifff(await readFile(file));
  if (hasFlag(args, "--json")) console.log(JSON.stringify(summary, null, 2));
  else printInspection(summary);
}

async function verifyCommand(args: string[]): Promise<void> {
  const file = args.find((arg) => !arg.startsWith("--"));
  if (!file) throw new Error("verify requires a .rifff file");
  const result = verifyRifff(await readFile(file));
  if (hasFlag(args, "--json")) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(result.ok ? "valid" : "invalid");
    if (result.stats) console.log(`  ${result.stats.loops} loop(s), ${result.stats.audioFiles} audio file(s), app ${result.stats.appVersion}`);
    for (const warning of result.warnings) console.log(`  warning: ${warning}`);
    for (const error of result.errors) console.log(`  error: ${error}`);
  }
  if (!result.ok) process.exitCode = 2;
}

async function extractCommand(args: string[]): Promise<void> {
  const positional = args.filter((arg) => !arg.startsWith("--"));
  if (!positional[0]) throw new Error("extract requires a .rifff file");
  const input = positional[0];
  const parsedPath = path.parse(input);
  const output = positional[1] ?? path.join(parsedPath.dir, `${parsedPath.name}.rifff-extracted`);
  await assertNewPath(output);
  const result = decomposeRifff(await readFile(input));
  await mkdir(output, { recursive: false });
  await Promise.all([
    writeFile(path.join(output, "metadata.json"), `${JSON.stringify(result.metadata, null, 2)}\n`),
    ...result.files.map((file) => writeFile(path.join(output, file.name), file.data)),
  ]);
  console.log(`extracted ${result.files.length} file(s) and metadata.json to ${output}`);
}

function collectFileReferences(value: unknown, output = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collectFileReferences(item, output);
  } else if (value && typeof value === "object") {
    if ("$rifffFile" in value && typeof value.$rifffFile === "string") output.add(value.$rifffFile);
    else for (const item of Object.values(value)) collectFileReferences(item, output);
  }
  return output;
}

function resolveContainedFile(directory: string, filename: string): string {
  const root = path.resolve(directory);
  const resolved = path.resolve(root, filename);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error(`metadata file reference escapes input directory: ${filename}`);
  }
  return resolved;
}

async function createCommand(args: string[]): Promise<void> {
  const positional = args.filter((arg) => !arg.startsWith("--"));
  if (positional.length < 2) throw new Error("create requires an input directory and output .rifff path");
  const directory = positional[0];
  const output = positional[1];
  if (!directory || !output) throw new Error("create requires an input directory and output .rifff path");
  await assertNewPath(output);
  const metadata = JSON.parse(await readFile(path.join(directory, "metadata.json"), "utf8")) as RifffExtractMetadata;
  const names = [...collectFileReferences(metadata)];
  const files = new Map(await Promise.all(
    names.map(async (name) => [name, await readFile(resolveContainedFile(directory, name))] as const),
  ));
  const bytes = composeRifff(metadata, files);
  const verification = verifyRifff(bytes);
  if (!verification.ok) throw new Error(`refusing to write invalid RIFFF: ${verification.errors.join("; ")}`);
  await writeFile(output, bytes);
  console.log(`created ${output} from ${files.size} embedded file(s)`);
}

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === "help" || command === "--help" || command === "-h") {
    console.log(usage);
    return;
  }
  if (command === "inspect") return inspectCommand(args);
  if (command === "verify") return verifyCommand(args);
  if (command === "extract") return extractCommand(args);
  if (command === "create") return createCommand(args);
  if (command === "convert" || command === "import-shared") {
    const [input, output] = args;
    if (!input || !output || args.length !== 2) throw new Error(`${command} requires input and output paths`);
    await assertNewPath(output);
    const bytes = command === "convert"
      ? convertToV2(await readFile(input))
      : await importSharedRifff(JSON.parse(await readFile(input, "utf8")) as Record<string, unknown>);
    await writeFile(output, bytes, { flag: "wx" });
    console.log(`created v2 RIFFF: ${output}`);
    return;
  }
  throw new Error(`unknown command ${JSON.stringify(command)}\n\n${usage}`);
}

main().catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)));
