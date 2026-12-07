import { subjectOf } from "./matcher.js";

export const SEEN = "seen";
export const CLAIMED = "claimed";

/*
 * URL rules apply to a tab only when it first shows a web page. `state` maps a
 * tab id to SEEN (already evaluated) or CLAIMED (placed by a URL rule, so
 * later title or domain rules must leave it alone). All functions are pure:
 * the background script keeps the state in storage.session.
 */

const isWebPage = (tab) => subjectOf(tab).domain !== "";

export function planTab(state, tab) {
  if (state[tab.id] === CLAIMED) {
    return { skip: true, firstLoad: false };
  }
  return { skip: false, firstLoad: isWebPage(tab) && state[tab.id] === undefined };
}

export function recordTab(state, tab, { firstLoad, rule }) {
  if (!firstLoad) {
    return state;
  }
  return { ...state, [tab.id]: rule?.field === "url" ? CLAIMED : SEEN };
}

/** Tabs already open when rules are (re)loaded count as evaluated: URL rules never sweep them. */
export function markSeen(state, tabs) {
  const next = { ...state };
  for (const tab of tabs) {
    if (isWebPage(tab) && next[tab.id] === undefined) {
      next[tab.id] = SEEN;
    }
  }
  return next;
}

export function forget(state, tabId) {
  const { [tabId]: _removed, ...rest } = state;
  return rest;
}
