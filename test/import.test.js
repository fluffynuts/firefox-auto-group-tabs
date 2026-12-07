import { test } from "node:test";
import assert from "node:assert/strict";
import { parseImportedRules, serializeRules } from "../src/import.js";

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

test("exported rules import back unchanged apart from their ids, whatever their field", () => {
  const rules = [
    { id: "a", field: "title", type: "contains", pattern: "Inbox", group: "mail", caseSensitive: true, enabled: true },
    { id: "b", field: "domain", type: "domain", pattern: "*.example.com:8080", group: "work", caseSensitive: false, enabled: false },
    { id: "c", field: "url", type: "regex", pattern: "^https://github\\.com/.*/pull/\\d+", group: "PRs", caseSensitive: false, enabled: true }
  ];
  const { imported, skipped } = parseImportedRules(JSON.parse(serializeRules(rules)), newId);
  assert.equal(skipped, 0);
  assert.deepEqual(imported.map(({ id, ...rest }) => rest), rules.map(({ id, ...rest }) => rest));
  assert.ok(imported.every((r, i) => r.id !== rules[i].id), "ids are fresh");
});

test("the exported file holds a list of rules under `rules`, without ids", () => {
  const exported = JSON.parse(serializeRules([{ id: "a", field: "url", type: "regex", pattern: "x", group: "g", caseSensitive: false, enabled: true }]));
  assert.deepEqual(Object.keys(exported), ["rules"]);
  assert.equal("id" in exported.rules[0], false);
});
