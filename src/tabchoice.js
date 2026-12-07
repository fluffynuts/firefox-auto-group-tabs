import { TYPES_BY_FIELD, escapeRegex, hostOf, subjectOf } from "./matcher.js";

const INTERNAL_SCHEMES = ["about:", "moz-extension:"];

/** Tabs a person could sensibly build a rule from: not Firefox's own pages, nor this extension's. */
export function selectableTabs(tabs) {
  return tabs.filter((tab) => tab.url && !INTERNAL_SCHEMES.some((scheme) => tab.url.startsWith(scheme)));
}

export const defaultTypeFor = (field) => TYPES_BY_FIELD[field][0];

/** What to pre-fill in the pattern box for a rule built from this tab. "" when the tab has nothing to offer. */
export function suggestedPattern(tab, field, type) {
  if (field === "title") {
    const title = tab.title || tab.url || "";
    return type === "regex" ? escapeRegex(title) : title;
  }
  if (field === "url") {
    return subjectOf(tab).domain ? `^${escapeRegex(tab.url)}` : "";
  }
  // A domain regex never sees the port, so anchor on the host name alone.
  if (type === "regex") {
    const { domain } = subjectOf(tab);
    return domain ? `^${escapeRegex(domain)}$` : "";
  }
  return hostOf(tab.url ?? "");
}

/** The text the tab list shows for a tab: its host and its title. */
export const listedHost = (tab) => hostOf(tab.url) || tab.url;
export const listedTitle = (tab) => tab.title || tab.url;

/** Tabs whose listed host or title contains every word typed, ignoring case. */
export function filterTabs(tabs, text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return tabs.filter((tab) => {
    const listed = `${listedHost(tab)}\n${listedTitle(tab)}`.toLowerCase();
    return words.every((word) => listed.includes(word));
  });
}
