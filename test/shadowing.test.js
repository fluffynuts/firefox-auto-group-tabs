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

test("title rules and rules above that cannot be compared are never reported", () => {
  const u = url("^https://github\\.com/pull");
  assert.equal(findShadowedRules([rule("title", "contains", "GitHub"), u]).size, 0);
  assert.equal(findShadowedRules([url("^https://github\\.com/"), u]).size, 0);
});

test("the shadowing rule that actually wins, the first from the top, is the one named", () => {
  const first = domain("github.com");
  const second = domain("*.github.com");
  const u = url("^https://github\\.com/pull");
  assert.equal(findShadowedRules([first, second, u]).get(u.id), first);
});
