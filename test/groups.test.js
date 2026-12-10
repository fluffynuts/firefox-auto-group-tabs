import { test } from "node:test";
import assert from "node:assert/strict";
import { groupSuggestions } from "../src/groups.js";

const rule = (group) => ({ group });
const open = (title) => ({ title });

test("suggests the group names used by rules and by open groups, once each", () => {
  const names = groupSuggestions([rule("yumbi prod"), rule("yumbi prod"), rule("social")], [open("social"), open("Reading")]);
  assert.deepEqual(names, ["Reading", "social", "yumbi prod"]);
});

test("sorts without regard to case", () => {
  assert.deepEqual(groupSuggestions([rule("beta"), rule("Alpha"), rule("gamma")], []), ["Alpha", "beta", "gamma"]);
});

test("ignores blank and missing names, such as unnamed groups and half-made rules", () => {
  assert.deepEqual(groupSuggestions([rule(""), rule("  "), {}], [open(""), open(undefined), open("work")]), ["work"]);
});

test("names that differ only in case are different groups, so both are offered", () => {
  assert.deepEqual(groupSuggestions([rule("Dev"), rule("dev")], []), ["Dev", "dev"]);
});

test("trims names so a stray space does not create a near-duplicate", () => {
  assert.deepEqual(groupSuggestions([rule(" yumbi prod "), rule("yumbi prod")], []), ["yumbi prod"]);
});
