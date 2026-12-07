import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { openOptionsPage, rule } from "./harness.js";

const themeCode = fs.readFileSync(path.resolve(import.meta.dirname, "../../src/theme.js"), "utf8");
const patternOf = (row) => row.querySelector('input[aria-label="Pattern"]');
const groupOf = (row) => row.querySelector('input[aria-label="Group name"]');
const errorsOf = (row) => [...row.querySelectorAll(".error")].map((e) => e.textContent);

test("the dark mode box starts in step with the page theme; toggling switches the page and remembers the choice", async () => {
  const page = await openOptionsPage({ theme: "dark" });
  assert.equal(page.$("#darkMode").checked, true);
  page.$("#darkMode").checked = false;
  page.fire(page.$("#darkMode"), "change");
  assert.equal(page.document.documentElement.dataset.theme, "light");
  assert.equal(page.localStorage.getItem("theme"), "light");
  page.$("#darkMode").checked = true;
  page.fire(page.$("#darkMode"), "change");
  assert.equal(page.document.documentElement.dataset.theme, "dark");
  assert.equal(page.localStorage.getItem("theme"), "dark");
});

test("theme.js picks the saved theme, else the system's, and ignores a garbage value", async () => {
  const page = await openOptionsPage();
  const themeFor = (stored, systemDark) => {
    page.localStorage.clear();
    if (stored) {
      page.localStorage.setItem("theme", stored);
    }
    globalThis.matchMedia = () => ({ matches: systemDark });
    delete page.document.documentElement.dataset.theme;
    (0, eval)(themeCode);
    return page.document.documentElement.dataset.theme;
  };
  assert.equal(themeFor(null, true), "dark");
  assert.equal(themeFor(null, false), "light");
  assert.equal(themeFor("light", true), "light");
  assert.equal(themeFor("dark", false), "dark");
  assert.equal(themeFor("purple", true), "dark");
});

test("a new rule is incomplete until it has a pattern and a group, and only then can another be added", async () => {
  const page = await openOptionsPage();
  assert.equal(page.$("#add").disabled, false);
  page.$("#add").click();
  const row = page.ruleRows()[0];
  assert.equal(page.$("#add").disabled, true);
  assert.ok(page.$("#add").title.length > 0, "the disabled button says why");
  assert.deepEqual(errorsOf(row), ["Pattern is required", ""]);

  page.type(patternOf(row), "vibe");
  assert.deepEqual(errorsOf(row), ["", "Group name is required"], "checked on every keystroke, no blur needed");
  assert.equal(page.$("#add").disabled, true);

  page.type(groupOf(row), "vibe");
  assert.deepEqual(errorsOf(row), ["", ""]);
  assert.equal(page.$("#add").disabled, false);
  assert.equal(page.store.rules, undefined, "nothing is saved while typing");
});

test("a rule is saved when a field is left, not on each keystroke", async () => {
  const page = await openOptionsPage();
  page.$("#add").click();
  const row = page.ruleRows()[0];
  page.type(patternOf(row), "vibe");
  page.type(groupOf(row), "vibe");
  page.fire(groupOf(row), "change");
  await page.flush();
  assert.equal(page.store.rules.length, 1);
  assert.equal(page.store.rules[0].pattern, "vibe");
  assert.equal(page.store.rules[0].group, "vibe");
});

test("pattern fields and both try boxes have spellcheck switched off", async () => {
  const page = await openOptionsPage({ rules: [rule("title", "startsWith", "vibe", "vibe")] });
  assert.equal(patternOf(page.ruleRows()[0]).spellcheck, false);
  assert.equal(page.$("#tryTitle").getAttribute("spellcheck"), "false");
  assert.equal(page.$("#tryDomain").getAttribute("spellcheck"), "false");
});

test("switching a rule to Domain offers the domain conditions, a domain placeholder and the shared help line", async () => {
  const page = await openOptionsPage({ rules: [rule("title", "startsWith", "vibe", "vibe")] });
  assert.equal(page.$("#domainHelp").hidden, true);
  const row = page.ruleRows()[0];
  page.commit(row.querySelector('select[aria-label="Match on"]'), "domain");
  await page.flush();
  const after = page.ruleRows()[0];
  assert.deepEqual([...after.querySelectorAll('select[aria-label="Condition"] option')].map((o) => o.value), ["domain", "regex"]);
  assert.equal(patternOf(after).placeholder, "example.com or *.example.com");
  assert.equal(after.querySelector(".hint"), null, "no per-row hint");
  assert.equal(page.$("#domainHelp").hidden, false);
  assert.equal(after.querySelector('input[type="checkbox"][title^="Domain names"]').disabled, true);
  assert.deepEqual([page.store.rules[0].field, page.store.rules[0].type], ["domain", "domain"]);
});

test("the shared domain help line hides again when the last domain rule becomes a title rule", async () => {
  const page = await openOptionsPage({ rules: [rule("domain", "domain", "example.com", "g")] });
  assert.equal(page.$("#domainHelp").hidden, false);
  page.commit(page.ruleRows()[0].querySelector('select[aria-label="Match on"]'), "title");
  await page.flush();
  assert.equal(page.$("#domainHelp").hidden, true);
});

test("a pasted address in a domain pattern is flagged under Pattern and blocks Add", async () => {
  const page = await openOptionsPage({ rules: [rule("domain", "domain", "example.com", "g")] });
  page.type(patternOf(page.ruleRows()[0]), "https://x.com/y");
  assert.match(errorsOf(page.ruleRows()[0])[0], /^Enter just a domain/);
  assert.equal(page.$("#add").disabled, true);
});

test("Try a domain finds the rule from a pasted address, in the cleaned wording, one result per non-empty line", async () => {
  const page = await openOptionsPage({ rules: [rule("domain", "domain", "*.example.com", "vibe")] });
  page.type(page.$("#tryDomain"), "https://app.example.com/page");
  assert.equal(page.$("#tryDomainResult").textContent, 'https://app.example.com/page → group "vibe" (domain is "*.example.com")');
  page.type(page.$("#tryDomain"), "app.example.com\nnotexample.com\n\n  https://x.example.com/p  ");
  const lines = page.$$("#tryDomainResult li").map((li) => li.textContent);
  assert.equal(lines.length, 3);
  assert.equal(lines[0], 'app.example.com → group "vibe" (domain is "*.example.com")');
  assert.match(lines[1], /no domain rule matches/);
  assert.match(lines[2], /^https:\/\/x\.example\.com\/p → group/);
});

test("Try a domain understands host:port, so a port rule can be tried", async () => {
  const page = await openOptionsPage({ rules: [rule("domain", "domain", "localhost:7263", "dev")] });
  page.type(page.$("#tryDomain"), "https://localhost:7263/moo\nhttp://localhost:12345");
  const lines = page.$$("#tryDomainResult li").map((li) => li.textContent);
  assert.equal(lines[0], 'https://localhost:7263/moo → group "dev" (domain is "localhost:7263")');
  assert.match(lines[1], /no domain rule matches/);
});

test("the examples section lists the worked examples, including the regex that is looser than it looks", async () => {
  const page = await openOptionsPage();
  assert.ok(page.$$("#exampleTable tbody tr").length >= 6);
  assert.match(page.$("#exampleTable").textContent, /mastodon\.social\.evil\.org/);
  assert.equal(page.$("#examples summary").textContent, "Examples");
  assert.equal(page.$("#examples summary h2"), null, "a heading inside the summary would break its layout");
});

test("deleting a rule removes its row and saves the rest; the button is an icon with a label", async () => {
  const page = await openOptionsPage({ rules: [rule("title", "contains", "a", "g1"), rule("title", "contains", "b", "g2")] });
  const button = page.ruleRows()[0].querySelector('button[aria-label="Delete rule"]');
  assert.ok(button.querySelector("svg"));
  assert.equal(button.textContent, "");
  button.click();
  await page.flush();
  assert.equal(page.ruleRows().length, 1);
  assert.deepEqual(page.store.rules.map((r) => r.pattern), ["b"]);
});

const previewRules = [rule("domain", "domain", "*.example.com", "vibe")];
const previewCells = (page) => page.$$("#previewBody tr").map((tr) => [...tr.children].map((td) => td.textContent));

test("the preview shows nothing until asked, then lists the matching tabs with title, domain and outcome", async () => {
  const page = await openOptionsPage({ rules: previewRules });
  assert.equal(page.$("#previewTable").hidden, true);
  page.$("#previewButton").click();
  await page.flush();
  const cells = previewCells(page);
  assert.equal(page.$("#previewTable").hidden, false);
  assert.equal(page.$$("#previewTable thead th").length, 3);
  assert.deepEqual(cells.map((c) => c[0]), ["Feed", "Docs", "Mail", "Pinned"]);
  assert.equal(cells[0][1], "app.example.com");
  assert.ok(cells[0][2].startsWith("➡️") && cells[0][2].includes('a new "vibe" group') && !cells[0][2].includes("out of"));
  assert.ok(cells[1][2].startsWith("⚠️") && cells[1][2].includes('Stays in "Reading"') && cells[1][2].includes("newly opened tab would go to"));
  assert.ok(cells[3][2].startsWith("📌"));
  assert.equal(page.$("#previewSummary").textContent, "4 of 8 open tabs match a rule; 4 don't.");
});

test("the preview shows non-matching tabs on request, and host:port for a non-default port", async () => {
  const page = await openOptionsPage({ rules: previewRules });
  page.$("#previewButton").click();
  await page.flush();
  page.$("#showUnmatched").checked = true;
  page.fire(page.$("#showUnmatched"), "change");
  const cells = previewCells(page);
  assert.equal(cells.length, 8);
  assert.deepEqual(cells[4], ["Other", "other.org", "❌ No rule matches"]);
  assert.equal(cells[5][1], "localhost:7263");
  page.$("#showUnmatched").checked = false;
  page.fire(page.$("#showUnmatched"), "change");
  assert.equal(previewCells(page).length, 4);
});

test("ticking 'also move grouped tabs' updates an open preview and says which group a tab leaves", async () => {
  const page = await openOptionsPage({ rules: previewRules });
  page.$("#previewButton").click();
  await page.flush();
  page.$("#moveGrouped").checked = true;
  page.fire(page.$("#moveGrouped"), "change");
  await page.flush();
  const second = previewCells(page)[1][2];
  assert.ok(second.startsWith("➡️") && second.includes('a new "vibe" group') && second.includes('out of "Reading"'));
});

test("the preview ignores URL rules, which only apply when a tab first loads", async () => {
  const page = await openOptionsPage({ rules: [rule("url", "regex", "^https://app\\.example\\.com/", "PRs")] });
  page.$("#previewButton").click();
  await page.flush();
  assert.equal(previewCells(page).length, 0);
});
