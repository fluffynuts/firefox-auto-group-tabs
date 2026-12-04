import { test } from "node:test";
import assert from "node:assert/strict";
import { parseImportedRules } from "../src/import.js";

let counter = 0;
const newId = () => `id${++counter}`;

test("a rule exported before domains existed imports as a title rule", () => {
  const { imported, skipped } = parseImportedRules(
    { rules: [{ type: "startsWith", pattern: "vibe", group: "vibe", caseSensitive: false, enabled: true }] }, newId);
  assert.equal(skipped, 0);
  assert.equal(imported.length, 1);
  assert.deepEqual({ ...imported[0], id: undefined }, {
    id: undefined, field: "title", type: "startsWith", pattern: "vibe", group: "vibe", caseSensitive: false, enabled: true
  });
});

test("domain rules keep their field, and every imported rule gets a fresh id", () => {
  const { imported } = parseImportedRules(
    [{ field: "domain", type: "domain", pattern: "*.example.com", group: " prod " }], newId);
  assert.equal(imported[0].field, "domain");
  assert.equal(imported[0].group, "prod");
  assert.match(imported[0].id, /^id\d+$/);
});

test("rules with an unknown field, a type that does not fit the field, or missing text are skipped and counted", () => {
  const { imported, skipped } = parseImportedRules([
    { field: "url", type: "contains", pattern: "x", group: "g" },
    { field: "domain", type: "startsWith", pattern: "x", group: "g" },
    { type: "contains", group: "g" },
    { type: "contains", pattern: "x" },
    null,
    { type: "contains", pattern: "ok", group: "g" }
  ], newId);
  assert.equal(imported.length, 1);
  assert.equal(imported[0].pattern, "ok");
  assert.equal(skipped, 5);
});

test("something that is not a list of rules is rejected", () => {
  assert.throws(() => parseImportedRules({ nope: 1 }, newId), /list of rules/);
});
