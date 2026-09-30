# Library import, conversion and extraction

These are libriff conventions, not file format requirements. Shared JSON input
and its provenance document are a library integration with Endlesss.

## Shared RIFFF metadata

Optionally include one `type: "SharedRifff"` document containing the original shared
JSON object. Preserve `_id` as the share ID and `doc_id` as the snapshot ID; preserve
nested `_id` fields too. Remove `_rev` recursively. Empty `effects` blocks, including
arrays of slots with null `current` values, may be omitted. Nonempty effects and
unknown fields are retained as metadata, without promising an effects engine.

Keep the original `rifff` and `loops` metadata nested in the shared document as
provenance. The standalone Rifff/Loop documents are authoritative for local playback
and embedded bytes. The shared document's attachment descriptions are references,
not additional embedded attachments. This avoids duplicating audio in the file.

Shared fields include `title`, `creators`, `user`, `private`, `react_counts.like`,
`liked_by_current_user`, `commentCount`, `comments`, `image_url`, and `rifff.image`.
Preserve comments as supplied, including IDs, authors, text and timestamps. Counts
may describe remote totals and need not equal the number of embedded comments.
For files created independently of Endlesss, use these same optional fields and
locally generated IDs; no CouchDB revision or Endlesss account is required.

## Import behavior

`importSharedRifff(object)` downloads audio attachments from the loops and the
single cover identified by `rifff.image`, plus avatars referenced by image attachment
metadata or image_url/avatar URL fields throughout the input. Arbitrary non-media
URLs are not downloaded. Each selected URL is
fetched once. CoverArt documents designate the cover; Avatar documents store avatars. Source JSON is not mutated. Its original link and hash
metadata stays in the SharedRifff document; standalone embedded attachments receive
the actual downloaded lengths and MD5 hashes.

Default limits are 128 MiB per asset and 512 MiB total, with a 60-second timeout per
request unless a caller supplies an AbortSignal. Imports fail on HTTP errors or
exceeded limits; no partial output is returned. Callers can inject `fetch` to apply
authentication, URL restrictions or custom transport. Do not expose unrestricted
server-side importing of untrusted URLs; a server should supply a fetch policy.
Browser imports require the remote server to permit CORS.

## Conversion and extraction

V1-to-v2 conversion keeps encoded audio and musical metadata, removes revisions
and empty effects, and writes the v2 envelope. It requires no network or re-encoding.
V2-to-v1 downgrade is not provided because v2 assets and metadata may not fit v1.

Extraction uses the existing `rifff-extract/v1` JSON schema: the schema version is
independent of the container version, which is stored in `header.version`.
Each embedded binary is replaced by `{ "$rifffFile": "filename" }`. Recomposition
loads those files and recalculates attachment lengths and MD5 hashes, including
non-audio assets. Original URL strings remain in metadata.
