# @rifff/librifff

Read, verify, create, inspect, extract, and convert classic Endlesss-compatible `.rifff` files and the RIFFF v2 format.

Install with `npm install @rifff/librifff`.

```ts
import { readRifff, verifyRifff } from "@rifff/librifff";

const verification = verifyRifff(fileBytes);
if (verification.valid) {
  const rifff = readRifff(fileBytes);
}
```

The package also provides the `rifff` command line tool. Run `npx rifff --help` for available commands.
