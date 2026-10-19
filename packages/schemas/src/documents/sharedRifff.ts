import type { SharedRifffData } from "../types.js"
import { SharedRifffSchema } from "../schemas/sharedRifff.js"
import { Loop } from "./loop.js"
import { Rifff } from "./rifff.js"

export class SharedRifff {
  data:SharedRifffData
  private constructor(readonly value: SharedRifffData)  {
    this.data=value
  }

  static parse(value: unknown): SharedRifff {
    return new SharedRifff(SharedRifffSchema.parse(value))
  }

  static fromData(data: SharedRifffData): SharedRifff {
    return new SharedRifff(data)
  }

  get id(): string {
    return this.data._id
  }

  get revision(): string {
    return this.data._rev
  }

  get rifff(): Rifff {
    return Rifff.fromData(this.data.rifff)
  }

  get loops(): Loop[] {
    return this.data.loops.map(Loop.fromData)
  }

  get likeCount(): number {
    return this.data.react_counts.like ?? 0
  }
}
