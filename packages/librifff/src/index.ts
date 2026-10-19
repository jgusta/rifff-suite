/** Public API. Internal modules import their dependencies directly. */
export * from "./constants.js";
export type * from "./types.js";
export { readHeader, writeHeader, headerToJSON } from "./header.js";
export { readRifff, writeRifff } from "./codec.js";
export { decomposeRifff, composeRifff } from "./extraction.js";
export { verifyRifff } from "./verification.js";
export { inspectRifff } from "./inspection.js";
export { md5Hex } from "./md5.js";
export { convertToV2, importSharedRifff, writeRifffV2 } from "./v2.js";
export type { SharedImportOptions } from "./v2.js";
