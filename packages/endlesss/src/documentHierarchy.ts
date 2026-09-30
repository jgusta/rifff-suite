export type DocumentTypeHierarchyNode = {
  name: string
  path: string
  children?: DocumentTypeHierarchyNode[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value)

const child = (
  name: string,
  path: string,
  children?: DocumentTypeHierarchyNode[],
): DocumentTypeHierarchyNode => ({
  name,
  path,
  ...(children && children.length > 0 ? { children } : {}),
})

const cdnAttachmentsHierarchy = (path = "cdn_attachments"): DocumentTypeHierarchyNode =>
  child("CdnAttachments", path, [
    child("CdnAttachment", `${path}.*`),
  ])

const rifffStateHierarchy = (path = "state"): DocumentTypeHierarchyNode =>
  child("RifffState", path, [
    child("RifffTrack[]", `${path}.playback`, [
      child("DspSlot[]", `${path}.playback[].effects.slots`),
      child("LooperSlot", `${path}.playback[].slot`, [
        child("Looper", `${path}.playback[].slot.current`),
      ]),
    ]),
  ])

const loopHierarchy = (_value: unknown, path = "$"): DocumentTypeHierarchyNode => {
  return child("Loop", path, [
    cdnAttachmentsHierarchy(`${path}.cdn_attachments`),
  ])
}

const rifffHierarchy = (_value: unknown, path = "$"): DocumentTypeHierarchyNode =>
  child("Rifff", path, [
    rifffStateHierarchy(`${path}.state`),
  ])

const sharedRifffHierarchy = (
  value: unknown,
  path = "$",
): DocumentTypeHierarchyNode => {
  const sharedRifff = isRecord(value) ? value : {}
  const loops = Array.isArray(sharedRifff.loops) ? sharedRifff.loops : []

  return child("SharedRifff", path, [
    cdnAttachmentsHierarchy(`${path}.cdn_attachments`),
    child("SharedRifffComment[]", `${path}.comments`),
    child("ReactionCounts", `${path}.react_counts`),
    rifffHierarchy(sharedRifff.rifff, `${path}.rifff`),
    child("Loop[]", `${path}.loops`, loopHierarchy(loops[0], `${path}.loops[]`).children),
  ])
}

export const getDocumentTypeHierarchy = (
  document: unknown,
): DocumentTypeHierarchyNode => {
  if (!isRecord(document)) {
    return child("UnknownDocument", "$")
  }

  switch (document.type) {
    case "Loop":
      return loopHierarchy(document)
    case "Rifff":
      return rifffHierarchy(document)
    case "SharedRifff":
      return sharedRifffHierarchy(document)
    default:
      return child(
        typeof document.type === "string"
          ? `UnknownDocument(${document.type})`
          : "UnknownDocument",
        "$",
      )
  }
}

export const formatDocumentTypeHierarchy = (
  hierarchy: DocumentTypeHierarchyNode,
  indent = "",
): string => {
  const line = hierarchy.path === "$"
    ? hierarchy.name
    : `${hierarchy.path}: ${hierarchy.name}`

  const childLines = hierarchy.children?.map((node) =>
    formatDocumentTypeHierarchy(node, `${indent}  `)
  ) ?? []

  return [indent + line, ...childLines].join("\n")
}

export const describeDocumentTypeHierarchy = (document: unknown): string =>
  formatDocumentTypeHierarchy(getDocumentTypeHierarchy(document))
