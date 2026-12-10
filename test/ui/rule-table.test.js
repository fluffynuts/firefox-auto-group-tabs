import { test } from "node:test";
import assert from "node:assert/strict";
import { openOptionsPage, rule } from "./harness.js";

const patternOf = (row) => row.querySelector('input[aria-label="Pattern"]');
const groupOf = (row) => row.querySelector('input[aria-label="Group name"]');
const warningOf = (row) => row.querySelector(".warning").textContent;
const offered = (page) => page.$$("#groupNames option").map((o) => o.value);

test("pasting an address into a domain 'is' pattern keeps just the domain, lower-cased", async () => {
  const page = await openOptionsPage({ rules: [rule("domain", "domain", "x.com", "g")] });
  const input = patternOf(page.ruleRows()[0]);
  input.select();
  const event = page.paste(input, "https://Some.Domain/a/b?x=1");
  assert.equal(event.defaultPrevented, true);
  assert.equal(input.value, "some.domain");
});

test("an address typed into a domain 'is' pattern is cleaned, and saved cleaned, when the field is left", async () => {
  const page = await openOptionsPage({ rules: [rule("domain", "domain", "x.com", "g")] });
  const input = patternOf(page.ruleRows()[0]);
  page.commit(input, "https://other.example.com:8080/x");
  await page.flush();
  assert.equal(input.value, "other.example.com:8080");
  assert.equal(page.store.rules[0].pattern, "other.example.com:8080");
});

test("title and domain-regex patterns are never altered by pasting", async () => {
  const page = await openOptionsPage({
    rules: [rule("title", "contains", "x", "g"), rule("domain", "regex", "^x", "g")]
  });
  for (const row of page.ruleRows()) {
    assert.equal(page.paste(patternOf(row), "https://Some.Domain/path").defaultPrevented, false);
  }
});

test("a title pattern containing a URL is left exactly as typed", async () => {
  const page = await openOptionsPage({ rules: [rule("title", "contains", "x", "g")] });
  const input = patternOf(page.ruleRows()[0]);
  page.commit(input, "https://Some.Domain/path");
  await page.flush();
  assert.equal(input.value, "https://Some.Domain/path");
});

test("open tab groups are offered as group names, and groups used by rules once each", async () => {
  const page = await openOptionsPage({
    rules: [rule("title", "contains", "a", "yumbi prod"), rule("title", "contains", "b", "yumbi prod")]
  });
  assert.deepEqual(offered(page), ["Reading", "social", "yumbi prod"]);
});

test("every group field, in the table and in the Select tab dialog, uses the list", async () => {
  const page = await openOptionsPage({ rules: [rule("title", "contains", "a", "g")] });
  assert.equal(groupOf(page.ruleRows()[0]).getAttribute("list"), "groupNames");
  assert.equal(page.$("#dlgGroup").getAttribute("list"), "groupNames");
});

test("a URL rule shown below a domain rule that already catches its pages is warned about", async () => {
  const page = await openOptionsPage({
    rules: [
      rule("domain", "domain", "github.com", "github", { id: "d" }),
      rule("url", "regex", "^https://github\\.com/.*/pull/.*", "PRs", { id: "u" })
    ]
  });
  assert.equal(warningOf(page.ruleRows()[0]), "");
  assert.ok(warningOf(page.ruleRows()[1]).includes('domain is "github.com"'));
  assert.ok(warningOf(page.ruleRows()[1]).includes("Move this rule above it"));
});

test("the shadow warning follows edits, disabling, and reordering", async () => {
  const page = await openOptionsPage({
    rules: [
      rule("domain", "domain", "github.com", "github", { id: "d" }),
      rule("url", "regex", "^https://github\\.com/.*/pull/.*", "PRs", { id: "u" })
    ]
  });
  const pattern = () => patternOf(page.ruleRows()[1]);
  const shadowed = () => warningOf(page.ruleRows()[1]) !== "";

  page.type(pattern(), "^https://github\\.com.*");
  assert.equal(shadowed(), false, "a pattern that no longer pins the host is not provably shadowed");
  page.type(pattern(), "^https://github\\.com/x");
  assert.equal(shadowed(), true);

  const enabled = () => page.ruleRows()[0].querySelector("input[type=checkbox]");
  enabled().checked = false;
  page.fire(enabled(), "change");
  await page.flush();
  assert.equal(shadowed(), false, "a disabled rule shadows nothing");
  enabled().checked = true;
  page.fire(enabled(), "change");
  await page.flush();
  assert.equal(shadowed(), true);

  page.ruleRows()[1].querySelectorAll("button")[0].click();
  await page.flush();
  assert.ok(page.ruleRows().every((row) => warningOf(row) === ""));
  assert.equal(page.store.rules[0].id, "u");
});
