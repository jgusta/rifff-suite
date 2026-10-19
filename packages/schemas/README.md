# @rifff/schemas

Zod schemas, TypeScript types, JSON deserialization, and document helpers for Endlesss data.

Install with `npm install @rifff/schemas`.

```ts
import { deserializeSharedRifffJson } from "@rifff/schemas";

const sharedRifff = deserializeSharedRifffJson(jsonText);
```

Use the exported schemas to validate objects that are already parsed, or the deserialization helpers to parse and validate JSON text.
