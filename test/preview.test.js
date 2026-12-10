import { test } from "node:test";
import assert from "node:assert/strict";
import { previewTab, previewTabs } from "../src/preview.js";

const rule = { id: "r", field: "domain", type: "domain", pattern: "*.example.com", group: "work", caseSensitive: false, enabled: true };
const tab = (extra = {}) => ({ id: 1, windowId: 1, groupId: -1, pinned: false, title: "T", url: "https://app.example.com/", ...extra });
const group = (id, title, windowId = 1) => ({ id, title, windowId });
const preview = (o) => previewTab({ rules: [rule], groups: [], moveGroupedTabs: false, ...o });

test("a tab matching no rule has nothing to preview", () => {
  assert.equal(preview({ tab: tab({ url: "https://other.org/" }) }).status, "no-match");
});

test("an ungrouped matching tab will move into the existing group", () => {
  const result = preview({ tab: tab(), groups: [group(5, "work")] });
  assert.equal(result.status, "will-move");
  assert.equal(result.rule, rule);
  assert.equal(result.targetGroup, "work");
});

test("an ungrouped matching tab will create the group when the window has none", () => {
  assert.equal(preview({ tab: tab(), groups: [] }).status, "will-create");
});

test("a group of the right name in another window does not count", () => {
  assert.equal(preview({ tab: tab(), groups: [group(5, "work", 2)] }).status, "will-create");
});

test("a tab already in the target group is already there", () => {
  assert.equal(preview({ tab: tab({ groupId: 5 }), groups: [group(5, "work")] }).status, "already-there");
});

test("a matching tab in another group stays, and the preview names that group, unless moving grouped tabs is on", () => {
  const groups = [group(5, "work"), group(6, "Reading")];
  const stays = preview({ tab: tab({ groupId: 6 }), groups });
  assert.equal(stays.status, "stays");
  assert.equal(stays.currentGroup, "Reading");
  assert.equal(preview({ tab: tab({ groupId: 6 }), groups, moveGroupedTabs: true }).status, "will-move");
});

test("with moving grouped tabs on and no target group, a grouped tab will create one", () => {
  assert.equal(preview({ tab: tab({ groupId: 6 }), groups: [group(6, "Reading")], moveGroupedTabs: true }).status, "will-create");
});

test("pinned tabs are never moved", () => {
  assert.equal(preview({ tab: tab({ pinned: true }), groups: [group(5, "work")] }).status, "pinned");
});

test("previewTabs lists matching tabs in order and counts the rest", () => {
  const tabs = [tab({ id: 1 }), tab({ id: 2, url: "https://other.org/" }), tab({ id: 3, url: "https://example.com/" })];
  const { entries, unmatched } = previewTabs({ tabs, rules: [rule], groups: [], moveGroupedTabs: false });
  assert.deepEqual(entries.map((e) => e.tab.id), [1, 3]);
  assert.equal(unmatched, 1);
});

test("previewTabs also returns every tab in order, with non-matching ones marked", () => {
  const tabs = [tab({ id: 1 }), tab({ id: 2, url: "https://other.org/" }), tab({ id: 3, url: "https://example.com/" })];
  const { all } = previewTabs({ tabs, rules: [rule], groups: [], moveGroupedTabs: false });
  assert.deepEqual(all.map((e) => [e.tab.id, e.status]), [[1, "will-create"], [2, "no-match"], [3, "will-create"]]);
});

const urlRule = { id: "u", field: "url", type: "regex", pattern: "^https://app\\.example\\.com/", group: "PRs", caseSensitive: false, enabled: true };

test("the preview ignores URL rules, as URL rules never sweep tabs that are already open", () => {
  assert.equal(preview({ rules: [urlRule], tab: tab() }).status, "no-match");
});

test("a URL rule above another rule does not stop the preview from using the rule below it", () => {
  const result = preview({ rules: [urlRule, rule], tab: tab(), groups: [group(5, "work")] });
  assert.equal(result.rule, rule);
  assert.equal(result.targetGroup, "work");
});
