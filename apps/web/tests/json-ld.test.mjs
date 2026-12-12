import assert from "node:assert/strict";
import { test } from "node:test";
import { serializeJsonLd } from "../src/lib/json-ld.ts";

test("JSON-LD renders editable strings as data and preserves their values", () => {
  const data = { name: "Research with <text> markers", description: "a < b" };
  const serialized = serializeJsonLd(data);
  assert.equal(serialized.includes("<"), false);
  assert.deepEqual(JSON.parse(serialized), data);
});
