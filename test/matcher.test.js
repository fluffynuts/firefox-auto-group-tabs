import { test } from "node:test";
import assert from "node:assert/strict";
import { compileRule, findMatchingRule, findRuleMatchingIgnoringCase } from "../src/matcher.js";

const rule = (type, pattern, extra = {}) => ({
  id: "r", type, pattern, group: "g", caseSensitive: false, enabled: true, ...extra
});

const matches = (r, title) => compileRule(r).test(title);

test("startsWith matches only the beginning", () => {
  const r = rule("startsWith", "vibe");
  assert.equal(matches(r, "vibe: session"), true);
  assert.equal(matches(r, "my vibe"), false);
});

test("contains matches anywhere", () => {
  const r = rule("contains", "vibe");
  assert.equal(matches(r, "my vibe page"), true);
  assert.equal(matches(r, "nothing"), false);
});

test("endsWith matches only the end", () => {
  const r = rule("endsWith", "- Jira");
  assert.equal(matches(r, "PROJ-1 - Jira"), true);
  assert.equal(matches(r, "Jira - PROJ-1"), false);
});

test("regex matches using the pattern", () => {
  const r = rule("regex", "^(vibe|code)\\b");
  assert.equal(matches(r, "code review"), true);
  assert.equal(matches(r, "decode"), false);
});

test("plain-text types treat regex metacharacters literally", () => {
  const r = rule("contains", "a.c");
  assert.equal(matches(r, "a.c"), true);
  assert.equal(matches(r, "abc"), false);
});

test("matching is case-insensitive by default", () => {
  assert.equal(matches(rule("startsWith", "VIBE"), "vibe x"), true);
  assert.equal(matches(rule("regex", "VIBE"), "vibe x"), true);
});

test("caseSensitive makes matching exact", () => {
  assert.equal(matches(rule("startsWith", "VIBE", { caseSensitive: true }), "vibe x"), false);
  assert.equal(matches(rule("regex", "VIBE", { caseSensitive: true }), "vibe x"), false);
  assert.equal(matches(rule("regex", "vibe", { caseSensitive: true }), "vibe x"), true);
});

test("an invalid regex reports an error instead of throwing", () => {
  const compiled = compileRule(rule("regex", "("));
  assert.equal(compiled.ok, false);
  assert.match(compiled.error, /./);
});

test("an empty pattern is invalid", () => {
  assert.equal(compileRule(rule("contains", "")).ok, false);
});

test("an unknown type is invalid", () => {
  assert.equal(compileRule(rule("sounds-like", "x")).ok, false);
});

test("an empty group name is invalid", () => {
  assert.equal(compileRule(rule("contains", "x", { group: "  " })).ok, false);
});

test("findMatchingRule returns the first enabled matching rule in order", () => {
  const rules = [
    rule("contains", "zzz", { id: "a" }),
    rule("contains", "vibe", { id: "b", enabled: false }),
    rule("contains", "vibe", { id: "c" }),
    rule("startsWith", "vibe", { id: "d" })
  ];
  assert.equal(findMatchingRule(rules, "vibe page").id, "c");
});

test("findMatchingRule skips invalid rules and returns undefined when nothing matches", () => {
  const rules = [rule("regex", "(", { id: "bad" }), rule("contains", "x", { id: "ok" })];
  assert.equal(findMatchingRule(rules, "x").id, "ok");
  assert.equal(findMatchingRule(rules, "nope"), undefined);
});

test("findRuleMatchingIgnoringCase finds a rule that only fails on case", () => {
  const strict = rule("startsWith", "vibe", { id: "s", caseSensitive: true });
  assert.equal(findMatchingRule([strict], "Vibe x"), undefined);
  assert.equal(findRuleMatchingIgnoringCase([strict], "Vibe x").id, "s");
});

test("findRuleMatchingIgnoringCase ignores disabled rules and non-matches", () => {
  const off = rule("startsWith", "vibe", { caseSensitive: true, enabled: false });
  assert.equal(findRuleMatchingIgnoringCase([off], "Vibe x"), undefined);
  assert.equal(findRuleMatchingIgnoringCase([rule("startsWith", "zzz")], "Vibe x"), undefined);
});
