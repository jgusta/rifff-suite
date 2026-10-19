import type { DocumentId, LooperData, RifffData } from "../types.js"
import { RifffSchema } from "../schemas/rifff.js"

export class Rifff {
  private constructor(readonly data: RifffData) {}

  static parse(value: unknown): Rifff {
    return new Rifff(RifffSchema.parse(value))
  }

  static fromData(data: RifffData): Rifff {
    return new Rifff(data)
  }

  get id(): string {
    return this.data._id
  }

  get revision(): string {
    return this.data._rev
  }

  get trackCount(): number {
    return this.data.state.playback.length
  }

  get activeLoopers(): LooperData[] {
    return this.data.state.playback
      .map((track) => track.slot.current)
      .filter((looper): looper is LooperData => Boolean(looper?.on))
  }

  get loopIds(): DocumentId[] {
    return this.data.state.playback
      .map((track) => track.slot.current?.currentLoop)
      .filter((id): id is DocumentId => Boolean(id))
  }
}
