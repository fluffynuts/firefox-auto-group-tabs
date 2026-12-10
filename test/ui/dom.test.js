import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

globalThis.document = new JSDOM("").window.document;
const { el } = await import("../../src/dom.js");

test("el sets properties and appends children, text and nodes alike", () => {
  const child = el("span", { textContent: "inner" });
  const node = el("p", { className: "note", title: "t" }, "text ", child);
  assert.equal(node.tagName, "P");
  assert.equal(node.className, "note");
  assert.equal(node.title, "t");
  assert.equal(node.textContent, "text inner");
  assert.equal(node.lastChild, child);
});

test("el with no props or children gives an empty element", () => {
  const node = el("div");
  assert.equal(node.attributes.length, 0);
  assert.equal(node.childNodes.length, 0);
});
