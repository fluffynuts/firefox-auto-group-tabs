import { test } from "node:test";
import assert from "node:assert/strict";
import { compileRule, findMatchingRule, findRuleMatchingIgnoringCase, subjectOf, subjectFromAddress, hostOf, cleanDomainPattern, DEFAULT_PORTS } from "../src/matcher.js";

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

test("domain patterns with a scheme, path, bad port, spaces or a misplaced * are invalid", () => {
  for (const bad of ["https://example.com", "example.com/path", "example.com:", "example.com:abc", "example.com:0", "example.com:65536", "example.com:80:90", ":8080", "exa mple.com", "ex*mple.com", "*example.com", "*.", "*.*.example.com"]) {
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
  assert.deepEqual(subjectOf({ title: "T", url: "https://App.Example.com:8443/a/b?q=1" }), { title: "T", domain: "app.example.com", port: "8443" });
  assert.equal(subjectOf({ title: "T", url: "http://example.com" }).domain, "example.com");
});

test("subjectOf gives no domain for non-web, malformed or missing addresses", () => {
  for (const url of ["about:blank", "file:///tmp/x.html", "moz-extension://abc/options.html", "not a url", "", undefined]) {
    assert.equal(subjectOf({ title: "T", url }).domain, "", String(url));
  }
});

test("an invalid rule says which input is at fault", () => {
  assert.equal(compileRule(rule("contains", "")).invalid, "pattern");
  assert.equal(compileRule(rule("regex", "(")).invalid, "pattern");
  assert.equal(compileRule(domainRule("domain", "https://example.com")).invalid, "pattern");
  assert.equal(compileRule(rule("contains", "x", { group: " " })).invalid, "group");
  assert.equal(compileRule(rule("sounds-like", "x")).invalid, "type");
  assert.equal(compileRule(rule("contains", "x")).invalid, undefined);
});

const subjectAt = (url) => subjectOf({ title: "T", url });
const matchesPort = (r, url) => findMatchingRule([{ ...r, enabled: true }], subjectAt(url)) !== undefined;

test("subjectOf reports the effective port, filling in the scheme's default", () => {
  assert.equal(subjectAt("http://example.com/").port, "80");
  assert.equal(subjectAt("https://example.com/").port, "443");
  assert.equal(subjectAt("https://example.com:443/").port, "443");
  assert.equal(subjectAt("http://localhost:7263/x").port, "7263");
  assert.equal(subjectAt("about:blank").port, "");
});

test("a domain rule without a port matches every port", () => {
  const r = domainRule("domain", "localhost");
  assert.equal(matchesPort(r, "http://localhost/"), true);
  assert.equal(matchesPort(r, "http://localhost:7263/"), true);
  assert.equal(matchesPort(r, "https://localhost:8443/"), true);
});

test("a domain rule with a port matches only that host and port", () => {
  const r = domainRule("domain", "localhost:7263");
  assert.equal(matchesPort(r, "http://localhost:7263/app"), true);
  assert.equal(matchesPort(r, "https://localhost:7263/"), true);
  assert.equal(matchesPort(r, "http://localhost:7264/"), false);
  assert.equal(matchesPort(r, "http://localhost/"), false);
  assert.equal(matchesPort(r, "http://other:7263/"), false);
});

test("an explicit default port matches the scheme's default but not other ports or schemes", () => {
  const r = domainRule("domain", "example.com:443");
  assert.equal(matchesPort(r, "https://example.com/"), true);
  assert.equal(matchesPort(r, "https://example.com:443/"), true);
  assert.equal(matchesPort(r, "https://example.com:8443/"), false);
  assert.equal(matchesPort(r, "http://example.com/"), false);
});

test("a *. domain rule with a port includes subdomains on that port only", () => {
  const r = domainRule("domain", "*.example.com:8080");
  assert.equal(matchesPort(r, "http://example.com:8080/"), true);
  assert.equal(matchesPort(r, "http://app.example.com:8080/"), true);
  assert.equal(matchesPort(r, "http://app.example.com:9090/"), false);
});

test("a domain regex still matches the hostname alone, whatever the port", () => {
  const r = domainRule("regex", "^localhost$");
  assert.equal(matchesPort(r, "http://localhost:7263/"), true);
});

test("subjectFromAddress reads a bare host, a host:port, or a full address", () => {
  assert.deepEqual(subjectFromAddress("Localhost"), { domain: "localhost", port: "" });
  assert.deepEqual(subjectFromAddress(" localhost:7263 "), { domain: "localhost", port: "7263" });
  assert.deepEqual(subjectFromAddress("http://localhost:7263/x?y"), { domain: "localhost", port: "7263" });
  assert.deepEqual(subjectFromAddress("https://example.com/"), { domain: "example.com", port: "443" });
});

test("a bare host without a port matches only rules without a port", () => {
  const withPort = domainRule("domain", "localhost:7263", { enabled: true });
  const without = domainRule("domain", "localhost", { enabled: true });
  assert.equal(findMatchingRule([withPort], subjectFromAddress("localhost")), undefined);
  assert.equal(findMatchingRule([without], subjectFromAddress("localhost")), without);
});

test("hostOf shows the host with a non-default port, and nothing for non-web addresses", () => {
  assert.equal(hostOf("http://localhost:7263/x"), "localhost:7263");
  assert.equal(hostOf("https://example.com:443/"), "example.com");
  assert.equal(hostOf("about:blank"), "");
});

test("cleanDomainPattern strips what the URL bar adds around a pasted domain", () => {
  assert.equal(cleanDomainPattern("https://some.domain"), "some.domain");
  assert.equal(cleanDomainPattern("https://some.domain/"), "some.domain");
  assert.equal(cleanDomainPattern("http://some.domain/a/b?c=1#d"), "some.domain");
  assert.equal(cleanDomainPattern("https://User:pw@Some.Domain:8080/a"), "some.domain:8080");
  assert.equal(cleanDomainPattern("some.domain/path"), "some.domain");
  assert.equal(cleanDomainPattern("  Example.COM \n"), "example.com");
});

test("cleanDomainPattern leaves a wildcard, a port and an already-clean domain alone", () => {
  assert.equal(cleanDomainPattern("*.example.com"), "*.example.com");
  assert.equal(cleanDomainPattern("https://*.example.com/x"), "*.example.com");
  assert.equal(cleanDomainPattern("localhost:7263"), "localhost:7263");
  assert.equal(cleanDomainPattern(""), "");
});

test("a rule with a bad pattern reports it even while the group is still empty", () => {
  const compiled = compileRule(domainRule("domain", "localhost&:7263", { group: "" }));
  assert.equal(compiled.ok, false);
  assert.ok(compiled.problems.pattern, "pattern problem is reported");
  assert.ok(compiled.problems.group, "group problem is reported too");
});

test("each problem is reported against its own input, and a good rule has none", () => {
  assert.deepEqual(Object.keys(compileRule(rule("contains", "x", { group: "" })).problems), ["group"]);
  assert.deepEqual(Object.keys(compileRule(rule("regex", "(", { group: "g" })).problems), ["pattern"]);
  assert.equal(compileRule(rule("contains", "x")).problems, undefined);
});

test("an empty pattern is reported alone; the group is asked for once there is a pattern", () => {
  assert.deepEqual(Object.keys(compileRule(rule("contains", "", { group: "" })).problems), ["pattern"]);
  assert.deepEqual(Object.keys(compileRule(rule("contains", "x", { group: "" })).problems), ["group"]);
});

test("the default ports are those of http and https, and nothing else counts as a web page", () => {
  assert.deepEqual(DEFAULT_PORTS, { http: "80", https: "443" });
  for (const url of ["ftp://example.com/", "constructor://example.com/", "toString://example.com/"]) {
    assert.deepEqual(subjectOf({ title: "T", url }), { title: "T", domain: "", port: "" }, url);
  }
});
