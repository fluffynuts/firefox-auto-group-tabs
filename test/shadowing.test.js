import { test } from "node:test";
import assert from "node:assert/strict";
import { pinnedAddress, findShadowedRules } from "../src/shadowing.js";

let counter = 0;
const rule = (field, type, pattern, extra = {}) => ({ id: `r${++counter}`, field, type, pattern, group: "g", caseSensitive: false, enabled: true, ...extra });
const url = (pattern, extra) => rule("url", "regex", pattern, extra);
const domain = (pattern, extra) => rule("domain", "domain", pattern, extra);

test("pinnedAddress reads the scheme and host a URL regex is anchored to", () => {
  assert.deepEqual(pinnedAddress("^https://github\\.com/.*/pull/.*"), { host: "github.com", port: "443" });
  assert.deepEqual(pinnedAddress("^http://example\\.org/x"), { host: "example.org", port: "80" });
  assert.deepEqual(pinnedAddress("^https:\\/\\/github\\.com\\/pull"), { host: "github.com", port: "443" });
  assert.deepEqual(pinnedAddress("^https://github\\.com$"), { host: "github.com", port: "443" });
});

test("pinnedAddress takes an explicit port, and leaves the port open when the scheme is", () => {
  assert.deepEqual(pinnedAddress("^http://localhost:7263/x"), { host: "localhost", port: "7263" });
  assert.deepEqual(pinnedAddress("^https?://example\\.com/x"), { host: "example.com", port: undefined });
  assert.deepEqual(pinnedAddress("^https?://example\\.com:8080/x"), { host: "example.com", port: "8080" });
});

test("pinnedAddress gives up when the host is not completely fixed", () => {
  for (const pattern of [
    "https://github\\.com/x",          // not anchored
    "^https://github\\.com.*",         // could continue into github.com.evil.org
    "^https://github\\.com",           // a bare prefix has the same problem
    "^https://(www\\.)?github\\.com/", // alternation
    "^https://.*\\.github\\.com/",
    "^https://[a-z]+\\.github\\.com/",
    "^https://github.com/",            // an unescaped dot matches any character
    "^.*github\\.com/",
    "^ftp://example\\.com/",
    "^https://exam\\ple\\.com/"        // an escape we do not understand
  ]) {
    assert.equal(pinnedAddress(pattern), null, pattern);
  }
});

test("a url rule below a domain rule for the same host is shadowed by it", () => {
  const d = domain("github.com");
  const u = url("^https://github\\.com/.*/pull/.*");
  const shadowed = findShadowedRules([d, u]);
  assert.equal(shadowed.get(u.id), d);
  assert.equal(shadowed.size, 1);
});

test("a url rule above the domain rule is fine", () => {
  assert.equal(findShadowedRules([url("^https://github\\.com/pull"), domain("github.com")]).size, 0);
});

test("wildcard and regex domain rules shadow too; unrelated or port-specific ones do not", () => {
  const u = url("^https://app\\.example\\.com/x");
  assert.equal(findShadowedRules([domain("*.example.com"), u]).get(u.id) !== undefined, true);
  assert.equal(findShadowedRules([rule("domain", "regex", "^app\\."), u]).get(u.id) !== undefined, true);
  assert.equal(findShadowedRules([domain("example.org"), u]).size, 0);
  assert.equal(findShadowedRules([domain("app.example.com:8443"), u]).size, 0);
  assert.equal(findShadowedRules([domain("app.example.com:443"), u]).get(u.id) !== undefined, true);
});

test("a port the url rule leaves open cannot be shadowed by a port-specific domain rule", () => {
  assert.equal(findShadowedRules([domain("example.com:443"), url("^https?://example\\.com/x")]).size, 0);
  assert.equal(findShadowedRules([domain("example.com"), url("^https?://example\\.com/x")]).size, 1);
});

test("disabled or invalid rules neither shadow nor get warned about", () => {
  const u = url("^https://github\\.com/pull");
  assert.equal(findShadowedRules([domain("github.com", { enabled: false }), u]).size, 0);
  assert.equal(findShadowedRules([domain("github.com", { group: "" }), u]).size, 0);
  assert.equal(findShadowedRules([domain("github.com"), url("^https://github\\.com/pull", { enabled: false })]).size, 0);
  assert.equal(findShadowedRules([domain("github.com"), url("(")]).size, 0);
});

test("a title rule above never shadows anything, and title rules are never reported", () => {
  const u = url("^https://github\\.com/pull");
  assert.equal(findShadowedRules([rule("title", "contains", "GitHub"), u]).size, 0);
  assert.equal(findShadowedRules([rule("title", "contains", "GitHub"), rule("title", "contains", "Hub")]).size, 0);
});

test("the shadowing rule that actually wins, the first from the top, is the one named", () => {
  const first = domain("github.com");
  const second = domain("*.github.com");
  const u = url("^https://github\\.com/pull");
  assert.equal(findShadowedRules([first, second, u]).get(u.id), first);
});

const shadowedBy = (above, below) => findShadowedRules([above, below]).get(below.id);
const regexDomain = (pattern, extra) => rule("domain", "regex", pattern, extra);

test("a wildcard domain rule shadows narrower domain rules under it, but not wider ones", () => {
  const wide = domain("*.example.com");
  assert.equal(shadowedBy(wide, domain("app.example.com")), wide);
  assert.equal(shadowedBy(wide, domain("*.app.example.com")), wide);
  assert.equal(shadowedBy(wide, domain("example.com")), wide);
  assert.equal(shadowedBy(domain("example.com"), domain("*.example.com")), undefined);
  assert.equal(shadowedBy(domain("app.example.com"), domain("*.example.com")), undefined);
  assert.equal(shadowedBy(domain("*.app.example.com"), domain("*.example.com")), undefined);
  assert.equal(shadowedBy(domain("*.example.com"), domain("example.org")), undefined);
  assert.equal(shadowedBy(domain("*.example.com"), domain("notexample.com")), undefined);
});

test("an identical domain rule below is shadowed", () => {
  const first = domain("example.com");
  assert.equal(shadowedBy(first, domain("EXAMPLE.com")), first);
});

test("domain ports: no port above covers any port below, a port covers only that port", () => {
  const any = domain("example.com");
  assert.equal(shadowedBy(any, domain("example.com:8080")), any);
  assert.equal(shadowedBy(domain("example.com:8080"), domain("example.com")), undefined);
  const exact = domain("example.com:8080");
  assert.equal(shadowedBy(exact, domain("example.com:8080")), exact);
  assert.equal(shadowedBy(exact, domain("example.com:9090")), undefined);
  assert.equal(shadowedBy(exact, domain("*.example.com:8080")), undefined);
  const wideOnPort = domain("*.example.com:8080");
  assert.equal(shadowedBy(wideOnPort, domain("app.example.com:8080")), wideOnPort);
  assert.equal(shadowedBy(wideOnPort, domain("app.example.com")), undefined);
});

test("a domain regex shadows a plain host it matches, whatever its port, but not wildcards", () => {
  const re = regexDomain("^app\\.");
  assert.equal(shadowedBy(re, domain("app.example.com")), re);
  assert.equal(shadowedBy(re, domain("app.example.com:8080")), re);
  assert.equal(shadowedBy(re, domain("www.example.com")), undefined);
  assert.equal(shadowedBy(re, domain("*.app.example.com")), undefined);
});

test("domain regexes are compared only when identical; a plain rule above a regex shadows nothing", () => {
  const re = regexDomain("^app\\.");
  assert.equal(shadowedBy(re, regexDomain("^app\\.")), re);
  assert.equal(shadowedBy(re, regexDomain("^app\\.x")), undefined);
  assert.equal(shadowedBy(domain("app.example.com"), regexDomain("^app\\.example\\.com$")), undefined);
});

test("an identical URL rule below is shadowed, unless that would change its case sensitivity", () => {
  const first = url("^https://github\\.com/pull/\\d+");
  assert.equal(shadowedBy(first, url("^https://github\\.com/pull/\\d+")), first);
  assert.equal(shadowedBy(url("^x", { caseSensitive: true }), url("^x", { caseSensitive: false })), undefined);
  const insensitive = url("^x", { caseSensitive: false });
  assert.equal(shadowedBy(insensitive, url("^x", { caseSensitive: true })), insensitive);
});

test("a URL rule that is only a literal prefix shadows URL rules that begin with the same prefix", () => {
  const broad = url("^https://github\\.com/");
  assert.equal(shadowedBy(broad, url("^https://github\\.com/org/.*/pull/\\d+")), broad);
  const withTail = url("^https://github\\.com/.*");
  assert.equal(shadowedBy(withTail, url("^https://github\\.com/org/pull")), withTail);
  const withAnchoredTail = url("^https://github\\.com/.*$");
  assert.equal(shadowedBy(withAnchoredTail, url("^https://github\\.com/org/pull")), withAnchoredTail);
  const insensitive = url("^HTTPS://github\\.com/");
  assert.equal(shadowedBy(insensitive, url("^https://github\\.com/x")), insensitive);
});

test("URL prefixes are not compared when that could be wrong", () => {
  const broad = url("^https://github\\.com/org/");
  assert.equal(shadowedBy(broad, url("^https://github\\.com/")), undefined, "narrower above wider");
  assert.equal(shadowedBy(broad, url("^https://github\\.com/org/x|^https://other\\.com/")), undefined, "alternation below");
  assert.equal(shadowedBy(url("^https://github\\.com/"), url("^https://github\\.com/?x")), undefined, "quantified last character");
  assert.equal(shadowedBy(url("^https://github\\.com/$"), url("^https://github\\.com/x")), undefined, "exact match above");
  assert.equal(shadowedBy(url("https://github\\.com/"), url("^https://github\\.com/x")), undefined, "unanchored above");
  assert.equal(shadowedBy(url("^https://(github|gitlab)\\.com/"), url("^https://github\\.com/x")), undefined, "group above");
  assert.equal(shadowedBy(url("^https://github\\.com/", { caseSensitive: true }), url("^HTTPS://github\\.com/x", { caseSensitive: false })), undefined, "case-sensitive above");
});

test("a domain rule is never shadowed by a URL rule, and URL rules do not shadow title rules", () => {
  assert.equal(shadowedBy(url("^https://github\\.com/"), domain("github.com")), undefined);
  assert.equal(shadowedBy(url("^https://github\\.com/"), rule("title", "contains", "x")), undefined);
});

test("an unescaped dot in the rule above covers the literal dot below (a common way to write a host)", () => {
  const loose = url("^https://github.com/.*");
  assert.equal(shadowedBy(loose, url("^https://github\\.com/.*/pull/.*")), loose);
  const loosePrefix = url("^https://github.com/");
  assert.equal(shadowedBy(loosePrefix, url("^https://github\\.com/org/pull")), loosePrefix);
  assert.equal(shadowedBy(loosePrefix, url("^https://github.com/org/pull")), loosePrefix);
  const wildcardInside = url("^a.c");
  assert.equal(shadowedBy(wildcardInside, url("^abc/x")), wildcardInside);
});

test("the narrower rule above the broader one is the right way round and is not warned about", () => {
  assert.equal(shadowedBy(url("^https://github\\.com/.*/pull/.*"), url("^https://github.com/.*")), undefined);
});

test("an unescaped dot in the rule below is not covered by a literal dot above", () => {
  assert.equal(shadowedBy(url("^https://github\\.com/"), url("^https://github.com/x")), undefined);
});

test("only plain single characters below are compared against the prefix above", () => {
  assert.equal(shadowedBy(url("^ab"), url("^a[bc]x")), undefined, "class");
  assert.equal(shadowedBy(url("^abc"), url("^ab*c")), undefined, "quantified earlier character");
  assert.equal(shadowedBy(url("^abc"), url("^ab+c")), undefined, "quantified earlier character, one or more");
  assert.equal(shadowedBy(url("^ab"), url("^a\\dx")), undefined, "escape sequence");
  assert.equal(shadowedBy(url("^abcd"), url("^abc")), undefined, "shorter below");
});
