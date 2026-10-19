# @rifff/player

A framework-independent Web Audio player for Endlesss-derived RIFFF data. It supports synchronized loop playback, playback controls, track muting, and audio resolution through configurable options.

Install with `npm install @rifff/player`.

```ts
import { RifffPlayer } from "@rifff/player";

const player = new RifffPlayer(options);
await player.load(rifff);
await player.play();
```

See the exported `RifffPlayerOptions` and `RifffPlaybackInput` types for the required audio context, audio resolver, and RIFFF input shape.
