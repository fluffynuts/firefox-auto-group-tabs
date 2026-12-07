import { test } from "node:test";
import assert from "node:assert/strict";
import { openOptionsPage } from "./harness.js";

async function openDialog(options) {
  const page = await openOptionsPage(options);
  page.$("#selectTab").click();
  await page.flush();
  return {
    ...page,
    dialog: page.$("#tabDialog"),
    tabRows: () => [...page.$("#tabDialogTable tbody").rows],
    filter: page.$("#tabFilter")
  };
}

test("opening lists the tabs from every window, without browser pages or extension pages, and locks page scrolling", async () => {
  const page = await openDialog();
  assert.ok(page.dialog.hasAttribute("open"));
  assert.ok(page.document.documentElement.classList.contains("dialog-open"));
  const text = page.tabRows().map((r) => r.textContent).join("|");
  assert.equal(page.tabRows().length, 6);
  assert.ok(!text.includes("Settings") && !text.includes("Ours"));
  assert.ok(text.includes("Dev"), "tabs in other windows are listed");
});

test("the form stays hidden, and Add disabled, until a tab is chosen", async () => {
  const page = await openDialog();
  assert.equal(page.$("#tabDialogForm").hidden, true);
  assert.equal(page.$("#dlgAdd").disabled, true);
});

test("choosing a tab offers a 'starts with' title rule using the full title", async () => {
  const page = await openDialog();
  page.tabRows()[0].click();
  assert.equal(page.$("#tabDialogForm").hidden, false);
  assert.equal(page.$("#dlgField").value, "title");
  assert.equal(page.$("#dlgType").value, "startsWith");
  assert.equal(page.$("#dlgPattern").value, "Feed");
});

test("switching to domain fills the tab's domain; the case box is ticked and disabled", async () => {
  const page = await openDialog();
  page.tabRows()[0].click();
  page.commit(page.$("#dlgField"), "domain");
  assert.equal(page.$("#dlgPattern").value, "app.example.com");
  assert.equal(page.$("#dlgType").value, "domain");
  assert.ok(page.$("#dlgCase").checked && page.$("#dlgCase").disabled);
});

test("a domain regex suggestion is anchored and escaped", async () => {
  const page = await openDialog();
  page.tabRows()[0].click();
  page.commit(page.$("#dlgField"), "domain");
  page.commit(page.$("#dlgType"), "regex");
  assert.equal(page.$("#dlgPattern").value, "^app\\.example\\.com$");
});

test("an edited pattern survives a condition change and is flagged when invalid for it", async () => {
  const page = await openDialog();
  page.tabRows()[0].click();
  page.commit(page.$("#dlgField"), "domain");
  page.commit(page.$("#dlgType"), "regex");
  page.type(page.$("#dlgPattern"), "^app\\.");
  page.commit(page.$("#dlgType"), "domain");
  assert.equal(page.$("#dlgPattern").value, "^app\\.");
  assert.notEqual(page.$("#dlgPatternError").textContent, "");
});

test("switching field refills the pattern even after an edit", async () => {
  const page = await openDialog();
  page.tabRows()[0].click();
  page.type(page.$("#dlgPattern"), "Fe");
  page.commit(page.$("#dlgField"), "domain");
  page.commit(page.$("#dlgField"), "title");
  assert.equal(page.$("#dlgPattern").value, "Feed");
});

test("Add stays disabled until a group is named, then adds the rule, closes the dialog and unlocks the page", async () => {
  const page = await openDialog();
  page.tabRows()[0].click();
  page.commit(page.$("#dlgField"), "domain");
  assert.ok(page.$("#dlgAdd").disabled);
  assert.notEqual(page.$("#dlgGroupError").textContent, "");
  page.type(page.$("#dlgGroup"), "work");
  assert.equal(page.$("#dlgAdd").disabled, false);
  const before = page.ruleRows().length;
  page.$("#dlgAdd").click();
  await page.flush();
  assert.ok(!page.dialog.hasAttribute("open"));
  assert.ok(!page.document.documentElement.classList.contains("dialog-open"));
  assert.equal(page.ruleRows().length, before + 1);
  const saved = page.store.rules.at(-1);
  assert.deepEqual(
    [saved.field, saved.type, saved.pattern, saved.group, saved.enabled],
    ["domain", "domain", "app.example.com", "work", true]
  );
});

test("Cancel adds nothing and unlocks the page", async () => {
  const page = await openDialog();
  page.tabRows()[1].click();
  page.$("#dlgCancel").click();
  await page.flush();
  assert.equal(page.store.rules, undefined);
  assert.ok(!page.document.documentElement.classList.contains("dialog-open"));
});

test("clicking the already-chosen row again keeps what was typed in the pattern", async () => {
  const page = await openDialog();
  page.tabRows()[0].click();
  page.type(page.$("#dlgPattern"), "Fe");
  page.tabRows()[0].click();
  assert.equal(page.$("#dlgPattern").value, "Fe");
});

test("clicking the radio button of the chosen row keeps what was typed in the pattern", async () => {
  const page = await openDialog();
  page.tabRows()[0].click();
  page.type(page.$("#dlgPattern"), "Fe");
  page.tabRows()[0].querySelector("input").click();
  assert.equal(page.$("#dlgPattern").value, "Fe");
});

test("choosing a different row replaces the suggestion", async () => {
  const page = await openDialog();
  page.tabRows()[0].click();
  page.type(page.$("#dlgPattern"), "Fe");
  page.tabRows()[1].click();
  assert.equal(page.$("#dlgPattern").value, "Docs");
});

test("filtering narrows the list as you type; a single match is chosen automatically", async () => {
  const page = await openDialog();
  assert.equal(page.document.activeElement, page.filter);
  page.type(page.filter, "example");
  assert.equal(page.tabRows().length, 4);
  assert.equal(page.$("#tabDialogForm").hidden, true);
  page.type(page.filter, "feed");
  assert.equal(page.tabRows().length, 1);
  assert.equal(page.$("#dlgPattern").value, "Feed");
  assert.ok(page.tabRows()[0].querySelector("input").checked);
});

test("no matches shows a message and keeps the edit; matching the chosen tab again does not overwrite it", async () => {
  const page = await openDialog();
  page.type(page.filter, "feed");
  page.type(page.$("#dlgPattern"), "Fe");
  page.type(page.filter, "feeds");
  assert.equal(page.tabRows().length, 0);
  assert.equal(page.$("#tabFilterEmpty").hidden, false);
  assert.equal(page.$("#dlgPattern").value, "Fe");
  page.type(page.filter, "feed");
  assert.equal(page.$("#dlgPattern").value, "Fe");
});

test("Escape clears the filter first, and only an empty filter lets Escape close the dialog", async () => {
  const page = await openDialog();
  page.type(page.filter, "example");
  const first = page.key(page.filter, "Escape");
  assert.equal(first.defaultPrevented, true);
  assert.equal(page.filter.value, "");
  assert.equal(page.tabRows().length, 6);
  assert.ok(page.dialog.hasAttribute("open"));
  assert.equal(page.key(page.filter, "Escape").defaultPrevented, false);
});

test("Enter with one match moves on to the group box; with several it does nothing but is swallowed", async () => {
  const page = await openDialog();
  page.type(page.filter, "mail");
  const one = page.key(page.filter, "Enter");
  assert.equal(one.defaultPrevented, true);
  assert.equal(page.$("#dlgPattern").value, "Mail");
  assert.equal(page.document.activeElement, page.$("#dlgGroup"));
  page.type(page.filter, "example");
  const several = page.key(page.filter, "Enter");
  assert.equal(several.defaultPrevented, true);
  assert.equal(page.$("#dlgPattern").value, "Mail");
  assert.equal(page.tabRows().length, 4);
});

test("reopening the dialog resets the filter", async () => {
  const page = await openDialog();
  page.type(page.filter, "example");
  page.$("#dlgCancel").click();
  page.$("#selectTab").click();
  await page.flush();
  assert.equal(page.filter.value, "");
  assert.equal(page.tabRows().length, 6);
});
