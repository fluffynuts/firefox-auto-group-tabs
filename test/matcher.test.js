import { test } from "node:test";
import assert from "node:assert/strict";
import { compileRule, findMatchingRule, findRuleMatchingIgnoringCase, subjectOf, domainFromInput } from "../src/matcher.js";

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
  assert.equal(findMatchingRule(rules, { title: "vibe page" }).id, "c");
});

test("findMatchingRule skips invalid rules and returns undefined when nothing matches", () => {
  const rules = [rule("regex", "(", { id: "bad" }), rule("contains", "x", { id: "ok" })];
  assert.equal(findMatchingRule(rules, { title: "x" }).id, "ok");
  assert.equal(findMatchingRule(rules, { title: "nope" }), undefined);
});

test("findRuleMatchingIgnoringCase finds a rule that only fails on case", () => {
  const strict = rule("startsWith", "vibe", { id: "s", caseSensitive: true });
  assert.equal(findMatchingRule([strict], { title: "Vibe x" }), undefined);
  assert.equal(findRuleMatchingIgnoringCase([strict], { title: "Vibe x" }).id, "s");
});

test("findRuleMatchingIgnoringCase ignores disabled rules and non-matches", () => {
  const off = rule("startsWith", "vibe", { caseSensitive: true, enabled: false });
  assert.equal(findRuleMatchingIgnoringCase([off], { title: "Vibe x" }), undefined);
  assert.equal(findRuleMatchingIgnoringCase([rule("startsWith", "zzz")], { title: "Vibe x" }), undefined);
});

const domainRule = (type, pattern, extra = {}) => rule(type, pattern, { field: "domain", ...extra });
const matchesDomain = (r, domain) => compileRule(r).test(domain);

test("a plain domain matches that host exactly, not its subdomains or lookalikes", () => {
  const r = domainRule("domain", "example.com");
  assert.equal(matchesDomain(r, "example.com"), true);
  assert.equal(matchesDomain(r, "app.example.com"), false);
  assert.equal(matchesDomain(r, "notexample.com"), false);
});

test("a *. domain matches the domain itself and subdomains at any depth, not lookalikes", () => {
  const r = domainRule("domain", "*.example.com");
  assert.equal(matchesDomain(r, "example.com"), true);
  assert.equal(matchesDomain(r, "app.example.com"), true);
  assert.equal(matchesDomain(r, "a.b.example.com"), true);
  assert.equal(matchesDomain(r, "notexample.com"), false);
  assert.equal(matchesDomain(r, "example.com.evil.org"), false);
});

test("domain matching ignores case in the pattern and in the host", () => {
  assert.equal(matchesDomain(domainRule("domain", "Example.COM", { caseSensitive: true }), "example.com"), true);
  assert.equal(matchesDomain(domainRule("regex", "^APP\\.", { caseSensitive: true }), "app.example.com"), true);
});

test("domain regex matches against the host", () => {
  const r = domainRule("regex", "^app\\.(za|ng)\\.example\\.com$");
  assert.equal(matchesDomain(r, "app.za.example.com"), true);
  assert.equal(matchesDomain(r, "app.ke.example.com"), false);
});

test("domain patterns with a scheme, path, port, spaces or a misplaced * are invalid", () => {
  for (const bad of ["https://example.com", "example.com/path", "example.com:8080", "exa mple.com", "ex*mple.com", "*example.com", "*.", "*.*.example.com"]) {
    assert.equal(compileRule(domainRule("domain", bad)).ok, false, bad);
  }
});

test("domain rules only accept the domain and regex types, title rules the string types", () => {
  assert.equal(compileRule(domainRule("startsWith", "app")).ok, false);
  assert.equal(compileRule(rule("domain", "example.com")).ok, false);
});

test("a rule without a field is a title rule", () => {
  const r = { id: "r", type: "startsWith", pattern: "vibe", group: "g", caseSensitive: false, enabled: true };
  assert.equal(findMatchingRule([r], { title: "vibe x", domain: "other.com" }), r);
});

test("findMatchingRule matches each rule against the field it names, first match winning", () => {
  const rules = [
    domainRule("domain", "*.example.com", { id: "d" }),
    rule("contains", "Dashboard", { id: "t" })
  ];
  const subject = { title: "Dashboard", domain: "app.example.com" };
  assert.equal(findMatchingRule(rules, subject).id, "d");
  assert.equal(findMatchingRule(rules, { title: "Dashboard", domain: "other.org" }).id, "t");
  assert.equal(findMatchingRule(rules, { title: "Home", domain: "other.org" }), undefined);
});

test("a rule never matches when its field has no value", () => {
  const r = domainRule("regex", ".*");
  assert.equal(findMatchingRule([r], { title: "x", domain: "" }), undefined);
  assert.equal(findMatchingRule([rule("regex", ".*")], { domain: "a.com" }), undefined);
});

test("subjectOf takes the hostname from http and https tabs", () => {
  assert.deepEqual(subjectOf({ title: "T", url: "https://App.Example.com:8443/a/b?q=1" }), { title: "T", domain: "app.example.com" });
  assert.equal(subjectOf({ title: "T", url: "http://example.com" }).domain, "example.com");
});

test("subjectOf gives no domain for non-web, malformed or missing addresses", () => {
  for (const url of ["about:blank", "file:///tmp/x.html", "moz-extension://abc/options.html", "not a url", "", undefined]) {
    assert.equal(subjectOf({ title: "T", url }).domain, "", String(url));
  }
});

test("domainFromInput accepts a bare domain or a pasted address", () => {
  assert.equal(domainFromInput("  App.Example.com "), "app.example.com");
  assert.equal(domainFromInput("https://App.Example.com:8443/a?b=1"), "app.example.com");
  assert.equal(domainFromInput(""), "");
});

test("an invalid rule says which input is at fault", () => {
  assert.equal(compileRule(rule("contains", "")).invalid, "pattern");
  assert.equal(compileRule(rule("regex", "(")).invalid, "pattern");
  assert.equal(compileRule(domainRule("domain", "https://example.com")).invalid, "pattern");
  assert.equal(compileRule(rule("contains", "x", { group: " " })).invalid, "group");
  assert.equal(compileRule(rule("sounds-like", "x")).invalid, "type");
  assert.equal(compileRule(rule("contains", "x")).invalid, undefined);
});
