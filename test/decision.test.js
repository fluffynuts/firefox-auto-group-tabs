import { test } from "node:test";
import assert from "node:assert/strict";
import { decideAction } from "../src/decision.js";

const NO_GROUP = -1;
const tab = (extra = {}) => ({ id: 1, pinned: false, groupId: NO_GROUP, ...extra });
const decide = (o) => decideAction({ groups: [], moveGroupedTabs: false, ...o });

test("pinned tabs are never moved", () => {
  const g = [{ id: 5, title: "vibe" }];
  assert.deepEqual(decide({ tab: tab({ pinned: true }), groupName: "vibe", groups: g }), { type: "none" });
});

test("ungrouped tab joins an existing group of that name", () => {
  const g = [{ id: 5, title: "vibe" }];
  assert.deepEqual(decide({ tab: tab(), groupName: "vibe", groups: g }), { type: "join", groupId: 5 });
});

test("ungrouped tab creates the group when none exists", () => {
  assert.deepEqual(decide({ tab: tab(), groupName: "vibe", groups: [{ id: 9, title: "other" }] }), { type: "create" });
});

test("tab already in the target group is left alone", () => {
  const g = [{ id: 5, title: "vibe" }];
  assert.deepEqual(decide({ tab: tab({ groupId: 5 }), groupName: "vibe", groups: g, moveGroupedTabs: true }), { type: "none" });
});

test("grouped tab is left alone when moveGroupedTabs is off, whether or not the target exists", () => {
  const g = [{ id: 5, title: "vibe" }];
  assert.deepEqual(decide({ tab: tab({ groupId: 7 }), groupName: "vibe", groups: g }), { type: "none" });
  assert.deepEqual(decide({ tab: tab({ groupId: 7 }), groupName: "vibe", groups: [] }), { type: "none" });
});

test("grouped tab moves to an existing target when moveGroupedTabs is on", () => {
  const g = [{ id: 5, title: "vibe" }];
  assert.deepEqual(decide({ tab: tab({ groupId: 7 }), groupName: "vibe", groups: g, moveGroupedTabs: true }), { type: "join", groupId: 5 });
});

test("grouped tab creates the target when moveGroupedTabs is on and none exists", () => {
  assert.deepEqual(decide({ tab: tab({ groupId: 7 }), groupName: "vibe", groups: [], moveGroupedTabs: true }), { type: "create" });
});

test("group names compare exactly, so a differently-cased group is a different group", () => {
  const g = [{ id: 5, title: "Vibe" }];
  assert.deepEqual(decide({ tab: tab(), groupName: "vibe", groups: g }), { type: "create" });
});
