import { test } from "node:test";
import assert from "node:assert/strict";
import { SEEN, CLAIMED, planTab, recordTab, markSeen, forget } from "../src/firstload.js";
import { compileRule, evaluationSubject, findMatchingRule } from "../src/matcher.js";

const tab = (id, url, title = "T") => ({ id, url, title });
const urlRule = (pattern, extra = {}) => ({ id: "u", field: "url", type: "regex", pattern, group: "PRs", caseSensitive: false, enabled: true, ...extra });
const PR = "https://github.com/org/repo/pull/12";

test("a url rule is a regex over the whole address, case-insensitive unless asked", () => {
  const subject = { title: "T", domain: "github.com", port: "443", url: PR };
  assert.equal(findMatchingRule([urlRule("github\\.com/[^/]+/[^/]+/pull/\\d+")], subject) !== undefined, true);
  assert.equal(findMatchingRule([urlRule("GITHUB\\.com/.+/pull/")], subject) !== undefined, true);
  assert.equal(findMatchingRule([urlRule("GITHUB\\.com/.+/pull/", { caseSensitive: true })], subject), undefined);
  assert.equal(findMatchingRule([urlRule("/issues/")], subject), undefined);
});

test("url rules only accept the regex type, and an invalid regex is reported", () => {
  assert.equal(compileRule(urlRule("x", { type: "contains" })).ok, false);
  assert.equal(compileRule(urlRule("(")).invalid, "pattern");
  assert.equal(compileRule(urlRule("x")).ok, true);
});

test("the url is part of the subject only on a tab's first load, and only for web pages", () => {
  assert.equal(evaluationSubject(tab(1, PR), true).url, PR);
  assert.equal(evaluationSubject(tab(1, PR), false).url, undefined);
  assert.equal(evaluationSubject(tab(1, "about:blank"), true).url, undefined);
  assert.equal(evaluationSubject(tab(1, PR, "Fix"), true).title, "Fix");
});

test("without the url in the subject a url rule never matches", () => {
  assert.equal(findMatchingRule([urlRule(".*")], evaluationSubject(tab(1, PR), false)), undefined);
  assert.notEqual(findMatchingRule([urlRule(".*")], evaluationSubject(tab(1, PR), true)), undefined);
});

test("the first real page a tab shows is its first load", () => {
  assert.deepEqual(planTab({}, tab(1, PR)), { skip: false, firstLoad: true });
});

test("a blank or internal page is not a first load, so the tab can still get one later", () => {
  assert.deepEqual(planTab({}, tab(1, "about:blank")), { skip: false, firstLoad: false });
  assert.deepEqual(planTab({}, tab(1, "about:newtab")), { skip: false, firstLoad: false });
});

test("a tab that has already been evaluated is not a first load again", () => {
  assert.deepEqual(planTab({ 1: SEEN }, tab(1, PR)), { skip: false, firstLoad: false });
});

test("a tab placed by a url rule is left alone afterwards", () => {
  assert.deepEqual(planTab({ 1: CLAIMED }, tab(1, PR)), { skip: true, firstLoad: false });
});

test("recordTab remembers a first load, and a url rule's claim; later evaluations change nothing", () => {
  assert.deepEqual(recordTab({}, tab(1, PR), { firstLoad: true, rule: undefined }), { 1: SEEN });
  assert.deepEqual(recordTab({}, tab(1, PR), { firstLoad: true, rule: { field: "title" } }), { 1: SEEN });
  assert.deepEqual(recordTab({}, tab(1, PR), { firstLoad: true, rule: urlRule("x") }), { 1: CLAIMED });
  assert.deepEqual(recordTab({ 1: SEEN }, tab(1, PR), { firstLoad: false, rule: urlRule("x") }), { 1: SEEN });
});

test("markSeen records the web pages already open, leaving existing entries and blank pages alone", () => {
  const state = markSeen({ 2: CLAIMED }, [tab(1, PR), tab(2, PR), tab(3, "about:blank")]);
  assert.deepEqual(state, { 1: SEEN, 2: CLAIMED });
});

test("forget drops a closed tab without touching the others", () => {
  assert.deepEqual(forget({ 1: SEEN, 2: CLAIMED }, 1), { 2: CLAIMED });
});
