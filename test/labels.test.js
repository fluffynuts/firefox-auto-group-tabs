import { test } from "node:test";
import assert from "node:assert/strict";
import { matchLine, nearMissText, ruleSummary, shadowWarning } from "../src/labels.js";
import { TYPES_BY_FIELD } from "../src/matcher.js";

const rule = (field, type, pattern, group = "social") => ({ field, type, pattern, group });

test("a rule is summarised as what it matches on, its condition and its pattern", () => {
  assert.equal(ruleSummary(rule("title", "startsWith", "Facebook")), 'tab title starts with "Facebook"');
  assert.equal(ruleSummary(rule("title", "contains", "gmail")), 'tab title contains "gmail"');
  assert.equal(ruleSummary(rule("title", "endsWith", "/ X")), 'tab title ends with "/ X"');
  assert.equal(ruleSummary(rule("title", "regex", "^a")), 'tab title matches regex "^a"');
  assert.equal(ruleSummary(rule("domain", "domain", "*.reddit.com")), 'domain is "*.reddit.com"');
  assert.equal(ruleSummary(rule("domain", "regex", "^mastodon\\.[a-z]+$")), 'domain matches regex "^mastodon\\.[a-z]+$"');
});

test("a rule without a field is summarised as a title rule", () => {
  assert.equal(ruleSummary({ type: "contains", pattern: "x", group: "g" }), 'tab title contains "x"');
});

test("a result line names the group first and the rule in brackets", () => {
  assert.equal(
    matchLine("mastodon.social", rule("domain", "regex", "^mastodon\\.[a-z]+$")),
    'mastodon.social → group "social" (domain matches regex "^mastodon\\.[a-z]+$")');
  assert.equal(
    matchLine("app.reddit.com", rule("domain", "domain", "*.reddit.com")),
    'app.reddit.com → group "social" (domain is "*.reddit.com")');
});

test("no result line repeats the word 'matches' back to back, whatever the rule type", () => {
  for (const [field, types] of Object.entries(TYPES_BY_FIELD)) {
    for (const type of types) {
      assert.doesNotMatch(matchLine("x", rule(field, type, "p")), /matches\s+\S*\s*matches/i, `${field} ${type}`);
      assert.doesNotMatch(matchLine("x", rule(field, type, "p")), /\bmatches matches\b/i, `${field} ${type}`);
    }
  }
});

test("a near miss says which rule would match if case were ignored", () => {
  assert.equal(
    nearMissText(rule("title", "startsWith", "vibe")),
    'no rule matches, but tab title starts with "vibe" would if "Case-insensitive" were ticked');
});

test("a shadowed rule's warning names the rule above and says to move this one up", () => {
  const above = rule("domain", "domain", "github.com");
  assert.equal(
    shadowWarning(above, { ...above, group: "other" }),
    '⚠️ This rule never takes effect: domain is "github.com", above it, already catches these tabs. Move this rule above it.');
});

test("when the rule above sends tabs to the same group, the warning calls the rule redundant, not dead", () => {
  const above = rule("domain", "domain", "github.com", "dev");
  const below = rule("url", "regex", "^https://github\\.com/x", "dev");
  assert.equal(
    shadowWarning(above, below),
    '⚠️ This rule is redundant: domain is "github.com", above it, already catches these tabs, and sends them to the same group. If you meant another group, check the group name or move this rule above it.');
});
