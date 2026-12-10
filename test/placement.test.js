import { test } from "node:test";
import assert from "node:assert/strict";
import { matchTab, placementFor } from "../src/placement.js";
import { CLAIMED, SEEN, markSeen } from "../src/firstload.js";

const PR = "https://github.com/org/repo/pull/12";
const tab = (extra = {}) => ({ id: 1, windowId: 1, groupId: -1, pinned: false, title: "T", url: PR, ...extra });
const urlRule = { id: "u", field: "url", type: "regex", pattern: "github\\.com/.*/pull/", group: "PRs", caseSensitive: false, enabled: true };
const domainRule = { id: "d", field: "domain", type: "domain", pattern: "github.com", group: "github", caseSensitive: false, enabled: true };
const group = (id, title, windowId = 1) => ({ id, title, windowId });

test("a tab's first web page can match a URL rule, which then claims the tab", () => {
  const result = matchTab({ tab: tab(), state: {}, rules: [urlRule] });
  assert.equal(result.rule, urlRule);
  assert.deepEqual(result.nextState, { 1: CLAIMED });
});

test("a first load matched by any other rule, or by none, only marks the tab seen", () => {
  assert.deepEqual(matchTab({ tab: tab(), state: {}, rules: [domainRule] }).nextState, { 1: SEEN });
  assert.equal(matchTab({ tab: tab(), state: {}, rules: [domainRule] }).rule, domainRule);
  const unmatched = matchTab({ tab: tab({ url: "https://other.org/" }), state: {}, rules: [urlRule] });
  assert.equal(unmatched.rule, undefined);
  assert.deepEqual(unmatched.nextState, { 1: SEEN });
});

test("rules are tried in order on a first load, so a domain rule above a URL rule wins", () => {
  assert.equal(matchTab({ tab: tab(), state: {}, rules: [domainRule, urlRule] }).rule, domainRule);
  assert.equal(matchTab({ tab: tab(), state: {}, rules: [urlRule, domainRule] }).rule, urlRule);
});

test("a tab already seen is not a first load: URL rules ignore it, other rules still apply, and the state is untouched", () => {
  const state = { 1: SEEN };
  const viaUrl = matchTab({ tab: tab(), state, rules: [urlRule] });
  assert.equal(viaUrl.rule, undefined);
  assert.equal(viaUrl.nextState, state, "same object, so the caller can tell nothing changed");
  const viaDomain = matchTab({ tab: tab(), state, rules: [urlRule, domainRule] });
  assert.equal(viaDomain.rule, domainRule);
  assert.equal(viaDomain.nextState, state);
});

test("a tab claimed by a URL rule is left alone by every rule afterwards", () => {
  const state = { 1: CLAIMED };
  const result = matchTab({ tab: tab(), state, rules: [domainRule] });
  assert.equal(result.rule, undefined);
  assert.equal(result.nextState, state);
});

test("a blank page is not a first load, so the tab can still get one when it shows a web page", () => {
  const blank = matchTab({ tab: tab({ url: "about:blank" }), state: {}, rules: [urlRule] });
  assert.equal(blank.rule, undefined);
  assert.deepEqual(blank.nextState, {});
  assert.equal(matchTab({ tab: tab(), state: blank.nextState, rules: [urlRule] }).rule, urlRule);
});

test("a sweep never gives URL rules a first load: tabs it marks as seen are skipped by them", () => {
  const tabs = [tab({ id: 1 }), tab({ id: 2, url: "https://github.com/org/repo/pull/13" })];
  const state = markSeen({}, tabs);
  for (const t of tabs) {
    assert.equal(matchTab({ tab: t, state, rules: [urlRule] }).rule, undefined, `tab ${t.id}`);
  }
});

test("a tab closed and its id reused starts afresh once forgotten", () => {
  assert.equal(matchTab({ tab: tab(), state: {}, rules: [urlRule] }).rule, urlRule);
});

test("placementFor joins the group of that name in the tab's own window, never another window's", () => {
  const groups = [group(9, "PRs", 2), group(5, "PRs", 1)];
  assert.deepEqual(placementFor({ tab: tab(), rule: urlRule, groups, moveGroupedTabs: false }).action, { type: "join", groupId: 5 });
  assert.deepEqual(placementFor({ tab: tab(), rule: urlRule, groups: [group(9, "PRs", 2)], moveGroupedTabs: false }).action, { type: "create" });
});

test("placementFor leaves pinned tabs, and grouped tabs unless the option is on", () => {
  const groups = [group(5, "PRs"), group(6, "other")];
  assert.deepEqual(placementFor({ tab: tab({ pinned: true }), rule: urlRule, groups, moveGroupedTabs: true }).action, { type: "none" });
  assert.deepEqual(placementFor({ tab: tab({ groupId: 6 }), rule: urlRule, groups, moveGroupedTabs: false }).action, { type: "none" });
  assert.deepEqual(placementFor({ tab: tab({ groupId: 6 }), rule: urlRule, groups, moveGroupedTabs: true }).action, { type: "join", groupId: 5 });
});

test("placementFor also returns the groups of the tab's window, for callers that describe the outcome", () => {
  const groups = [group(9, "PRs", 2), group(5, "PRs", 1)];
  assert.deepEqual(placementFor({ tab: tab(), rule: urlRule, groups, moveGroupedTabs: false }).windowGroups, [group(5, "PRs", 1)]);
});
