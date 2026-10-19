import type { LoopData } from "../types.js"
import { LoopSchema } from "../schemas/loop.js"

export class Loop {
  private constructor(readonly data: LoopData) {
    this.data = data
  }
  static parse(value: unknown): Loop {
    return new Loop(LoopSchema.parse(value))
  }

  static fromData(data: LoopData): Loop {
    return new Loop(data)
  }

  get id(): string {
    return this.data._id
  }

  get durationSeconds(): number {
    return this.data.length / this.data.sampleRate
  }

  get lengthInBeats(): number {
    return this.data.length16ths / 4
  }

  get audioUrl(): string | undefined {
    return this.data.cdn_attachments.oggAudio?.url
      ?? this.data.cdn_attachments.flacAudio?.url
      ?? this.data.bufferURL
  }
}
