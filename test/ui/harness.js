import { JSDOM } from "jsdom";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SRC = path.resolve(import.meta.dirname, "../../src");

export const SAMPLE_TABS = [
  { id: 1, windowId: 1, groupId: -1, pinned: false, title: "Feed", url: "https://app.example.com/feed" },
  { id: 2, windowId: 1, groupId: 7, pinned: false, title: "Docs", url: "https://docs.example.com/" },
  { id: 3, windowId: 1, groupId: 5, pinned: false, title: "Mail", url: "https://example.com/mail" },
  { id: 4, windowId: 1, groupId: -1, pinned: true, title: "Pinned", url: "https://example.com/p" },
  { id: 5, windowId: 1, groupId: -1, pinned: false, title: "Other", url: "https://other.org/" },
  { id: 6, windowId: 2, groupId: -1, pinned: false, title: "Dev", url: "http://localhost:7263/" },
  { id: 7, windowId: 2, groupId: -1, pinned: false, title: "Settings", url: "about:preferences" },
  { id: 8, windowId: 2, groupId: -1, pinned: false, title: "Ours", url: "moz-extension://abc/options.html" }
];
export const SAMPLE_GROUPS = [{ id: 5, windowId: 1, title: "social" }, { id: 7, windowId: 1, title: "Reading" }];

export const rule = (field, type, pattern, group, extra = {}) =>
  ({ id: `${field}-${type}-${pattern}`, field, type, pattern, group, caseSensitive: false, enabled: true, ...extra });

let pageCounter = 0;

/**
 * Loads the real options page (HTML and scripts) into a fresh jsdom, against a
 * fake `browser`, and returns handles for driving it. Every call gets its own
 * page and storage, so tests do not share state.
 */
export async function openOptionsPage({ rules, moveGroupedTabs, tabs = SAMPLE_TABS, groups = SAMPLE_GROUPS, theme } = {}) {
  const html = fs.readFileSync(path.join(SRC, "options.html"), "utf8").replace(/<script[^>]*><\/script>/g, "");
  const dom = new JSDOM(html, { url: "moz-extension://test/options.html" });
  const { window } = dom;
  const memory = new Map();
  const localStorage = {
    getItem: (k) => (memory.has(k) ? memory.get(k) : null),
    setItem: (k, v) => { memory.set(k, String(v)); },
    clear: () => memory.clear()
  };
  Object.defineProperty(window, "localStorage", { value: localStorage });
  // jsdom has no <dialog> behaviour; close() fires "close" as a browser does.
  window.HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
  window.HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
    this.dispatchEvent(new window.Event("close"));
  };
  if (theme) {
    window.document.documentElement.dataset.theme = theme;
  }

  const store = {};
  if (rules) {
    store.rules = rules;
  }
  if (moveGroupedTabs !== undefined) {
    store.moveGroupedTabs = moveGroupedTabs;
  }
  Object.assign(globalThis, { document: window.document, Event: window.Event, localStorage });
  globalThis.browser = {
    storage: { local: { get: async () => ({ ...store }), set: async (o) => { Object.assign(store, o); } } },
    tabs: { query: async () => tabs },
    tabGroups: { query: async () => groups }
  };
  // A new module instance per page: options.js reads the document when it loads.
  await import(`${pathToFileURL(path.join(SRC, "options.js")).href}?page=${++pageCounter}`);

  const { document } = window;
  const $ = (selector) => document.querySelector(selector);
  const fire = (node, type, init) => node.dispatchEvent(new window.Event(type, { bubbles: true, ...init }));
  return {
    window, document, store, localStorage, $, fire,
    $$: (selector) => [...document.querySelectorAll(selector)],
    // Runs the promise chains that event handlers start (saving, reading tabs).
    flush: () => new Promise((resolve) => setImmediate(resolve)),
    type(node, value) {
      node.value = value;
      fire(node, "input");
    },
    // A change event after setting a value: what leaving a field or choosing an option does.
    commit(node, value) {
      node.value = value;
      fire(node, "change");
    },
    key(node, key) {
      const event = new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      node.dispatchEvent(event);
      return event;
    },
    paste(node, text) {
      const event = new window.Event("paste", { bubbles: true, cancelable: true });
      event.clipboardData = { getData: () => text };
      node.dispatchEvent(event);
      return event;
    },
    ruleRows: () => [...document.querySelectorAll("#rules tbody tr")]
  };
}
