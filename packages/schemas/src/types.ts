export type TimestampMs = number
export type IsoDateString = string
export type DocumentId = string
export type RevisionId = string

export type CdnAttachmentType =
  | "shared_rifff"
  | "oggAudio"
  | "flacAudio"
  | "avatars"

export type CdnAttachmentData = {
  endpoint: string
  hash: string
  key: string
  length: number
  mime: string
  url: string
  bucket?: string
}

export type CdnAttachmentsData<T extends CdnAttachmentType = CdnAttachmentType> =
  Partial<Record<T, CdnAttachmentData>>

export type RifffColor =
  | "0"
  | "ffe4506b"
  | "fff05aa9"
  | "ffe6cd47"
  | "ff1de3c0"
  | "ff8c5ff4"
  | "ff53ca66"
  | "ff4d9de0"
  | "fff07b39"
  | "ffe2de2a"
  | "ff17d4a3"
  | "fff05d39"
  | "ff1bae83"
  | "ffffffff"
  | string

export type RifffDocumentType = "Rifff"
export type SharedRifffDocumentType = "SharedRifff"

export type EndlesssDocumentType =
  | RifffDocumentType
  | "Loop"
  | SharedRifffDocumentType
  | "ChatMessage"
  | "Profile"
  | "Member"

export type EndlesssDocument<T extends EndlesssDocumentType> = {
  _id: DocumentId
  _rev: RevisionId
  type: T
}

export type LooperData = {
  on: boolean
  type: "Looper"
  currentLoop: DocumentId
  gain: number
}

export type DspSlotData<T = unknown> = {
  current: T | null
  type?: "DSP"
}

export type RifffTrackData = {
  effects: {
    slots: DspSlotData[]
    type?: "DSP"
  }
  slot: DspSlotData<LooperData>
  type?: "DSP"
}

export type RifffStateData = {
  barLength: number
  bps: number
  playback: RifffTrackData[]
  type?: "DSP"
}

export type RifffData = EndlesssDocument<RifffDocumentType> & {
  app_version: number
  brightness: number
  colour: RifffColor
  created: TimestampMs
  layerColours: RifffColor[]
  magnitude: number
  peakData: number[]
  root: number
  scale: number
  sentBy: string
  state: RifffStateData
  userName: string
  image?: string
  jamId?: string
}

export type LoopData = EndlesssDocument<"Loop"> & {
  app_version: number
  barLength: number
  bps: number
  cdn_attachments: CdnAttachmentsData<"oggAudio" | "flacAudio">
  colourHistory: RifffColor[]
  created: TimestampMs
  creatorUserName: string
  isBass: boolean
  isDrum: boolean
  isMic: boolean
  isNote: boolean
  length: number
  length16ths: number
  originalPitch: number
  presetName: string
  primaryColour: RifffColor
  sampleRate: number
  bufferPath?: string
  bufferURL?: string
  isNormalised?: boolean
  maxAllowedPeakLevel?: number
  peakLevel?: number
}

export type SharedRifffCommentData = {
  id: string
  userId: string
  message: string
  dateTime: TimestampMs
  dateTimeIso: IsoDateString
  canDelete: boolean
}

export type ReactionCountsData = {
  like?: number
  [reaction: string]: number | undefined
}

type SharedRifffRifffReference = {
  rifff: RifffData
}

export type SharedRifffData = EndlesssDocument<SharedRifffDocumentType> & SharedRifffRifffReference & {
  action_timestamp: TimestampMs
  action_timestamp_iso: IsoDateString
  cdn_attachments: CdnAttachmentsData<"shared_rifff" | "avatars">
  commentCount: number
  comments: SharedRifffCommentData[]
  creators: string[]
  doc_id: DocumentId
  image: boolean
  image_url: string
  loops: LoopData[]
  private: boolean
  react_counts: ReactionCountsData
  title: string
  user: string
  liked_by_current_user?: boolean
}

export type ChatMessageData = EndlesssDocument<"ChatMessage"> & {
  app_version: number
  created: TimestampMs
  message: string
  name: string
}

export type ProfileData = EndlesssDocument<"Profile"> & {
  app_version: number
  bio: string
  created: TimestampMs
  displayName: string
}

export type MemberData = EndlesssDocument<"Member"> & {
  join_date: TimestampMs
  join_date_iso: IsoDateString
  roles: string[]
}

export type EndlesssApiDocumentData =
  | RifffData
  | LoopData
  | SharedRifffData
  | ChatMessageData
  | ProfileData
  | MemberData

export type CouchRow<TDocument = unknown, TValue = { rev: RevisionId }, TKey = string> = {
  id: DocumentId
  key: TKey
  value: TValue
  doc?: TDocument
}

export type CouchResponse<TDocument = unknown, TValue = unknown, TKey = string> = {
  total_rows: number
  offset: number
  rows: CouchRow<TDocument, TValue, TKey>[]
}

export type RiffLoopsResponse = CouchResponse<
  undefined,
  DocumentId[],
  TimestampMs
>

export type JamDocumentsResponse = CouchResponse<EndlesssApiDocumentData>

type RifffFeedData =
  {
    rifffs: SharedRifffData[]
  }

export type RifffFeedChartResponse = {
  data: {
    start: TimestampMs
    startISO: IsoDateString
    end: TimestampMs
    endISO: IsoDateString
  } & RifffFeedData
  meta: {
    limit: number
    skip: number
    total_hits: number
  }
}

