import { test } from "node:test";
import assert from "node:assert/strict";
import { openOptionsPage, rule } from "./harness.js";

test("the harness loads the real page with the stored rules", async () => {
  const page = await openOptionsPage({ rules: [rule("title", "startsWith", "vibe", "vibe")] });
  assert.equal(page.ruleRows().length, 1);
  assert.equal(page.ruleRows()[0].querySelector('input[aria-label="Pattern"]').value, "vibe");
});

test("each page is separate: another page has its own rules and storage", async () => {
  const first = await openOptionsPage({ rules: [rule("title", "startsWith", "a", "g")] });
  const second = await openOptionsPage();
  assert.equal(second.ruleRows().length, 0);
  assert.equal(first.ruleRows().length, 1);
  assert.notEqual(first.store, second.store);
});
