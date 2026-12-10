import { test } from "node:test";
import assert from "node:assert/strict";
import { selectableTabs, suggestedPattern, defaultTypeFor, filterTabs } from "../src/tabchoice.js";
import { compileRule, evaluationSubject, findMatchingRule, subjectOf } from "../src/matcher.js";

const tab = (url, title = "T", extra = {}) => ({ id: 1, url, title, ...extra });

test("selectableTabs drops internal about: pages and extension pages, keeping order and every window", () => {
  const tabs = [
    tab("https://a.example.com/", "A", { id: 1, windowId: 1 }),
    tab("about:preferences", "Settings", { id: 2 }),
    tab("moz-extension://abc/options.html", "Ours", { id: 3 }),
    tab("http://localhost:7263/", "Dev", { id: 4, windowId: 2 }),
    tab("about:blank", "", { id: 5 }),
    tab("file:///tmp/x.html", "Local file", { id: 6 })
  ];
  assert.deepEqual(selectableTabs(tabs).map((t) => t.id), [1, 4, 6]);
});

test("selectableTabs tolerates tabs without a url", () => {
  assert.deepEqual(selectableTabs([{ id: 1 }, tab("https://x.org/", "X", { id: 2 })]).map((t) => t.id), [2]);
});

test("a title rule starts from the full title; the domain rule from the host with any non-default port", () => {
  const t = tab("http://localhost:7263/app", "My App — Home");
  assert.equal(suggestedPattern(t, "title", "startsWith"), "My App — Home");
  assert.equal(suggestedPattern(t, "title", "contains"), "My App — Home");
  assert.equal(suggestedPattern(t, "domain", "domain"), "localhost:7263");
  assert.equal(suggestedPattern(tab("https://example.com:443/"), "domain", "domain"), "example.com");
});

test("regex suggestions are escaped, and a domain regex is anchored and ignores the port", () => {
  const t = tab("https://app.example.com:8443/x", "Price (USD) [new]? 1+1");
  assert.equal(suggestedPattern(t, "title", "regex"), "Price \\(USD\\) \\[new\\]\\? 1\\+1");
  assert.equal(suggestedPattern(t, "domain", "regex"), "^app\\.example\\.com$");
});

test("every suggestion matches the tab it came from", () => {
  const t = tab("http://localhost:7263/app", "Price (USD) [new]? 1+1");
  for (const [field, type] of [["title", "startsWith"], ["title", "contains"], ["title", "endsWith"], ["title", "regex"], ["domain", "domain"], ["domain", "regex"]]) {
    const rule = { field, type, pattern: suggestedPattern(t, field, type), group: "g", caseSensitive: false, enabled: true };
    assert.equal(compileRule(rule).ok, true, `${field} ${type}`);
    assert.equal(findMatchingRule([rule], subjectOf(t)), rule, `${field} ${type}`);
  }
});

test("a tab with no title falls back to its address for a title rule", () => {
  assert.equal(suggestedPattern(tab("https://x.org/p", ""), "title", "startsWith"), "https://x.org/p");
});

test("no suggestion for a domain rule on a page without a domain", () => {
  assert.equal(suggestedPattern(tab("file:///tmp/x.html"), "domain", "domain"), "");
});

test("each field starts with its first condition, titles with starts with", () => {
  assert.equal(defaultTypeFor("title"), "startsWith");
  assert.equal(defaultTypeFor("domain"), "domain");
});

const sample = [
  tab("https://app.example.com/feed", "Home Feed", { id: 1 }),
  tab("http://localhost:7263/", "Yumbi Dev", { id: 2 }),
  tab("https://github.com/org/repo/pull/12", "Fix the thing by Someone · Pull Request #12", { id: 3 })
];

test("filterTabs with no text keeps every tab", () => {
  assert.deepEqual(filterTabs(sample, "").map((t) => t.id), [1, 2, 3]);
  assert.deepEqual(filterTabs(sample, "   ").map((t) => t.id), [1, 2, 3]);
});

test("filterTabs matches the title or the domain, ignoring case", () => {
  assert.deepEqual(filterTabs(sample, "yumbi").map((t) => t.id), [2]);
  assert.deepEqual(filterTabs(sample, "GITHUB").map((t) => t.id), [3]);
  assert.deepEqual(filterTabs(sample, "localhost:7263").map((t) => t.id), [2]);
});

test("filterTabs requires every word, each in the title or the domain", () => {
  assert.deepEqual(filterTabs(sample, "github pull").map((t) => t.id), [3]);
  assert.deepEqual(filterTabs(sample, "github feed").map((t) => t.id), []);
});

test("filterTabs does not match the path of the address, only what the list shows", () => {
  assert.deepEqual(filterTabs(sample, "repo/pull").map((t) => t.id), []);
});

test("a url suggestion is the escaped address, anchored at the start, and matches its tab", () => {
  const t = tab("https://github.com/org/repo/pull/12?x=1", "PR");
  const pattern = suggestedPattern(t, "url", "regex");
  assert.equal(pattern, "^https://github\\.com/org/repo/pull/12\\?x=1");
  const rule = { field: "url", type: "regex", pattern, group: "g", caseSensitive: false, enabled: true };
  assert.equal(findMatchingRule([rule], evaluationSubject(t, true)), rule);
  assert.equal(suggestedPattern(tab("about:blank"), "url", "regex"), "");
});
