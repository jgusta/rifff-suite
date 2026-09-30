# .rifff2 File Format Specification

Specification version: 2.0 — draft, 2026-09-27.

This document defines the portable file format independently of libriff, its CLI,
or any source service. The preferred extension is `.rifff2`; the envelope version,
not the filename, determines how the bytes are interpreted. A file renamed from
`.rifff` to `.rifff2` is not thereby converted. Use `application/octet-stream`
when serving the container; no dedicated media type is defined here.

“Must” states a conformance requirement; “should” states a recommendation.

Version 2 is not an Endlesss-compatible export. Readers supporting
v2 should also accept v1. Existing v1 writers remain unchanged. All integers below
in the envelope are unsigned and use big-endian byte order. Payload numbers use
MessagePack's numeric encodings, including floating-point values.

## File layout

| Offset | Bytes | Meaning |
| --- | --- | --- |
| 0 | 4 | ASCII `NDLS` (`4e 44 4c 53`) |
| 4 | 4 | Envelope version: `00 00 00 02` |
| 8 | 4 | Producer application version; zero if unspecified |
| 12 | 4 | Encoding marker: `01 00 03 00` |
| 16 | 32 | Reserved; new v2 writers write zero bytes |
| 48 | remainder | One zlib stream containing a MessagePack document array |

Use zlib framing, not raw DEFLATE or gzip. The decompressed root is a MessagePack
array of maps with UTF-8 string keys. Attachment bytes use MessagePack **bin**,
never base64 strings or arrays of integers. Metadata uses JSON-compatible values.
Map order is insignificant. Readers must reject unknown envelope versions rather
than guessing the format. There is no whole-file checksum in the reserved field.

To implement a writer without libriff: construct the documents described below,
encode them with any MessagePack implementation, compress with any zlib
implementation, then prepend the 48-byte header. No proprietary library is needed.

## Documents and playback

Document order is not significant. A reader must resolve references across the
complete document array. Each document has a string `type`; the defined media
document types are `Rifff`, `Loop`, `CoverArt`, and `Avatar`.

Include one `type: "Rifff"` snapshot and up to 16 `type: "Loop"` documents.
Loop `_id` values must be nonempty unique strings. Snapshot `state.playback` is
an ordered array of zero to 16 slots. A slot is empty when `slot.current` is null;
otherwise `slot.current.currentLoop` names a loop `_id`. `on` controls audibility;
`gain` is a linear amplitude multiplier, default 1. Muted loops continue advancing
on the same clock. Start all loops together and repeat each loop at its own length.
Pause/resume preserves the common playback position.

Snapshot `state.bps` is beats per second, `root` and `scale` retain the v1 numeric
mapping, and timestamps are Unix milliseconds. Original loop metadata such as
`length16ths`, `sampleRate`, `bps`, colours, normalization and creator fields may
be retained. This container does not mandate a time-stretch or pitch-shift engine.

### Snapshot fields

| Field | Meaning |
| --- | --- |
| `type` | Required, `Rifff` |
| `_id` | Snapshot identifier; a nonempty string is recommended |
| `title` | Optional human-readable RIFFF title |
| `userName` | Optional creator name |
| `creators` | Optional array of creator names |
| `created` | Optional creation timestamp in Unix milliseconds |
| `state.bps` | Optional finite positive beats per second; BPM = bps × 60 |
| `state.barLength` | Optional source musical length metadata |
| `state.playback` | Ordered playback slots, maximum 16 |
| `root` | Optional integer musical root, 0–11 |
| `scale` | Optional integer scale identifier, 0–17 |
| `react_counts.like` | Optional nonnegative integer like count |
| `comments` | Optional array of comment objects |
| `commentCount` | Optional nonnegative total comment count |

Comments may contain `id`, `userId`, `message`, and `dateTime` (Unix milliseconds).
The count may exceed the embedded comments when only part of a conversation is
included. Missing social fields mean unknown or absent, not necessarily zero.
These optional fields live on the Rifff snapshot; no shared-service document is
required. Application-specific provenance may separately retain source metadata.

Store tempo at its available precision. Four decimal places is a presentation
convention for BPM, not a requirement to round the stored `bps` value. A filename
is not an authoritative source of tempo or other metadata.

### Musical identifiers

Root values in order 0–11: C, Db, D, Eb, E, F, F#, G, G#, A, A#, B.

| Scale ID | Scale |
| --- | --- |
| 0 | Major (Ionian) |
| 1 | Dorian |
| 2 | Phrygian |
| 3 | Lydian |
| 4 | Mixolydian |
| 5 | Minor (Aeolian) |
| 6 | Locrian |
| 7 | Minor Pentatonic |
| 8 | Major Pentatonic |
| 9 | Suspended Pentatonic |
| 10 | Blues Minor Pentatonic |
| 11 | Blues Major Pentatonic |
| 12 | Harmonic Minor |
| 13 | Melodic Minor |
| 14 | Double Harmonic |
| 15 | Blues |
| 16 | Whole Tone |
| 17 | Chromatic |

### Loop fields

Each Loop must have a unique `_id` and at least one embedded audio attachment.
Optional descriptive fields include `creatorUserName` and `presetName`.
`sampleRate`, when present, is in Hz; `length16ths` is a musical length measured
in sixteenth notes. Actual encoded media determines the decoded sample count.
Unknown metadata must not be interpreted as executable effects or code.

Playback `slot.current.on` is a boolean (legacy numeric 0/1 is also accepted).
Omitted `on` means muted. `gain`, if present, must be finite and nonnegative.
A slot may reference only an existing Loop. Empty slots do not create audio voices.

Every Loop holds encoded audio under `cdn_attachments`, keyed by attachment name.
Multiple representations may be stored; consumers choose one supported audio
representation per loop, not one voice per attachment. Supported media include:

| Format | MIME | Suggested extension |
| --- | --- | --- |
| AIFF | `audio/aiff`, `audio/x-aiff` | `.aif` |
| WAV | `audio/wav`, `audio/x-wav`, `audio/wave` | `.wav` |
| MP3 | `audio/mpeg` | `.mp3` |
| AAC / MPEG-4 audio | `audio/aac`, `audio/mp4` | `.aac`, `.m4a` |
| FLAC | `audio/flac` | `.flac` |
| Ogg | `audio/ogg` | `.ogg` |

Storage does not imply browser codec support. An unsupported codec must be reported
by the player.

## Audio and cover art

An embedded attachment is a map containing:

```
{ mime: "audio/flac", data: <MessagePack bin>, length: <byte count>,
  hash: <32 lowercase hexadecimal MD5 digits>, url: <original URL, optional> }
```

`hash` describes the embedded bytes and is an integrity check, not authentication.
Writers should include both `length` and `hash`. If present, `length` must equal
the number of bytes in `data`, and `hash` must match their MD5 digest. An omitted
digest does not prevent decoding. Every attachment must include `mime` and `data`.
Preserve original `url`, `endpoint`, `bucket`, `key`, and unknown fields when known.
Binary attachments belong directly under a document's `cdn_attachments` map.
Only loop audio, one optional cover image, and avatar images are allowed.
The image is explicitly designated by a `type: "CoverArt"` document containing
`cdn_attachments.cover`, with an `image/*` MIME type and embedded binary data.
There may be at most one CoverArt document and exactly one attachment on it.
Avatar images use `type: "Avatar"` documents, each with a single image attachment
at `cdn_attachments.avatar`. Multiple avatars are permitted and are never cover art.
Images do not consume playback slots. Arbitrary Asset documents and non-audio
loop attachments are invalid. Files without artwork may omit
CoverArt entirely.

Cover art is selected by document type and attachment key, never by image order,
filename, or URL. A reader must not silently substitute an avatar for missing cover
art. An Avatar may carry `userId` or `userName` identifying its owner; these are
optional. Original URLs may also associate an avatar with metadata references.

An original URL resolves offline by finding an embedded attachment whose `url`
matches that string exactly. Different URLs are distinct references even when the
downloaded bytes match. URLs in metadata are retained, never replaced by local paths.

## Extension metadata

Additional application-defined metadata and document types may be preserved.
Readers must not interpret unknown documents as playback instructions.
Source-service JSON objects and import workflows are outside this specification.
No shared-service object is required to create a v2 file.

Extensions may add metadata but must not bypass the media restrictions by embedding
binary files under unknown keys or document types. Binary file data belongs only
in the defined audio, cover, or avatar attachments.

## Reader and writer conformance

A reader must check the magic and version, inflate the zlib payload, decode one
MessagePack document array, and resolve playback references. Invalid media roles,
duplicate loop IDs, more than 16 loops or slots, multiple covers, missing referenced
loops, or mismatched declared lengths/digests are invalid files. A reader should
report malformed or unsupported content clearly. It should impose its own limits
on compressed input, inflated bytes, decoded audio, and image dimensions; this
specification does not prescribe implementation-specific memory budgets.

Reading a file requires no network access. URLs are provenance and reference
metadata, not instructions to download, execute, or open remote content.

A writer constructs the document array, encodes it as MessagePack, zlib-compresses
the encoded bytes, and prepends the envelope. Compression level and map key order
are not significant; equivalent files need not be byte-identical.

V1 uses envelope version 1 and an eight-loop layout. A v2-capable application
should recognize it without renaming or rewriting the file. The audio bytes can
be retained unchanged when constructing a v2 file from compatible v1 documents.
V2 files are not required to be readable by Endlesss or other v1-only applications.

## Minimal payload example

Below, `BINARY_AUDIO` means actual MessagePack bin bytes, not a literal string.
Compute the length and MD5 from those bytes before encoding.

```js
[
  { type: "Loop", _id: "loop-1", cdn_attachments: {
    audio: { mime: "audio/wav", data: BINARY_AUDIO, length: BYTE_COUNT, hash: MD5_HEX }
  } },
  { type: "Rifff", _id: "riff-1", title: "My RIFFF", userName: "creator", state: { bps: 2, playback: [
    { slot: { current: { currentLoop: "loop-1", on: true, gain: 1 } } }
  ] } }
]
```

Optional image documents use the following structure (replace all binary and
digest placeholders with actual values):

```js
{ type: "CoverArt", cdn_attachments: {
  cover: { mime: "image/png", data: COVER_BYTES, length: COVER_LENGTH, hash: COVER_MD5 }
} }

{ type: "Avatar", userName: "creator", cdn_attachments: {
  avatar: { mime: "image/jpeg", data: AVATAR_BYTES, length: AVATAR_LENGTH, hash: AVATAR_MD5 }
} }
```
