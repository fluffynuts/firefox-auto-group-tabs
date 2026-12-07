import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const { window } = new JSDOM("<input id=i><input id=g><p id=pe></p><p id=ge></p><input type=checkbox id=c>");
Object.assign(globalThis, { document: window.document, Event: window.Event });
const { fieldOptions, typeOptions, applyCaseRule, showProblems, cleanDomainOnChange, cleanDomainPaste } =
  await import("../../src/ruleform.js");
const { compileRule } = await import("../../src/matcher.js");

const byId = (id) => window.document.getElementById(id);

test("fieldOptions lists title, domain and URL with their labels", () => {
  assert.deepEqual(fieldOptions().map((o) => o.value), ["title", "domain", "url"]);
  assert.ok(fieldOptions().every((o) => o.textContent !== ""));
});

test("typeOptions offers only the conditions the field supports", () => {
  assert.deepEqual(typeOptions("url").map((o) => o.value), ["regex"]);
  assert.deepEqual(typeOptions("domain").map((o) => o.value), ["domain", "regex"]);
  assert.ok(typeOptions("title").length > 2);
});

test("applyCaseRule locks the case box ticked for domains and leaves it free otherwise", () => {
  const box = byId("c");
  box.checked = false;
  applyCaseRule(box, "title");
  assert.deepEqual([box.checked, box.disabled], [false, false]);
  applyCaseRule(box, "domain");
  assert.deepEqual([box.checked, box.disabled], [true, true]);
  assert.match(box.title, /never case-sensitive/);
  applyCaseRule(box, "url");
  assert.equal(box.disabled, false);
});

const els = () => ({ pattern: byId("i"), patternError: byId("pe"), group: byId("g"), groupError: byId("ge") });

test("showProblems shows each message and marks the fields invalid", () => {
  byId("g").value = "";
  const e = els();
  showProblems(compileRule({ field: "title", type: "contains", pattern: "", group: "", caseSensitive: false }), e);
  assert.notEqual(e.patternError.textContent, "");
  assert.equal(e.pattern.ariaInvalid, "true");
});

test("showProblems clears everything for a valid rule", () => {
  const e = els();
  showProblems(compileRule({ field: "title", type: "contains", pattern: "a", group: "g", caseSensitive: false }), e);
  assert.deepEqual([e.patternError.textContent, e.groupError.textContent, e.pattern.ariaInvalid, e.group.ariaInvalid], ["", "", "false", "false"]);
});

test("an empty group is flagged by default, but not when flagEmptyGroup is off", () => {
  const e = els();
  e.group.value = "";
  const compiled = compileRule({ field: "title", type: "contains", pattern: "a", group: "", caseSensitive: false });
  showProblems(compiled, e);
  assert.equal(e.group.ariaInvalid, "true");
  showProblems(compiled, e, { flagEmptyGroup: false });
  assert.equal(e.group.ariaInvalid, "false");
  assert.notEqual(e.groupError.textContent, "", "the message is still shown");
});

test("cleanDomainOnChange cleans only while it applies", () => {
  const input = byId("i");
  let applies = false;
  cleanDomainOnChange(input, () => applies);
  input.value = "https://A.com/x";
  input.dispatchEvent(new Event("change"));
  assert.equal(input.value, "https://A.com/x");
  applies = true;
  input.dispatchEvent(new Event("change"));
  assert.equal(input.value, "a.com");
});

test("cleanDomainPaste replaces the selection with the cleaned domain", () => {
  const input = byId("g");
  cleanDomainPaste(input);
  input.value = "old";
  input.select();
  const event = new Event("paste", { cancelable: true });
  event.clipboardData = { getData: () => "https://B.org/p" };
  input.dispatchEvent(event);
  assert.equal(input.value, "b.org");
});
