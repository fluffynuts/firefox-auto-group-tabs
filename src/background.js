"use strict";

const GROUP_TITLE = "vibe";
const TITLE_PREFIX = /^vibe/i;

/** @param {browser.tabs.Tab} tab */
async function maybeGroup(tab) {
  if (tab.pinned || !tab.title || !TITLE_PREFIX.test(tab.title)) {
    return;
  }

  // Only use a "vibe" group in the tab's own window; tabs.group() with a
  // groupId from another window would drag the tab across windows.
  const groups = await browser.tabGroups.query({
    title: GROUP_TITLE,
    windowId: tab.windowId
  });

  if (groups.length > 0) {
    if (tab.groupId === groups[0].id) {
      return; // already home
    }
    await browser.tabs.group({ tabIds: [tab.id], groupId: groups[0].id });
    return;
  }

  // No vibe group in this window yet: create one (only if the tab isn't
  // already in some other group the user put it in deliberately).
  if (tab.groupId !== -1) {
    return;
  }
  const groupId = await browser.tabs.group({
    tabIds: [tab.id],
    createProperties: { windowId: tab.windowId }
  });
  await browser.tabGroups.update(groupId, { title: GROUP_TITLE });
}

browser.tabs.onUpdated.addListener(
  (tabId, changeInfo, tab) => {
    maybeGroup(tab).catch((e) => console.error("vibe-grouper:", e));
  },
  { properties: ["title"] }
);

// Sweep existing tabs when the extension starts.
async function sweep() {
  const tabs = await browser.tabs.query({});
  for (const tab of tabs) {
    await maybeGroup(tab).catch((e) => console.error("vibe-grouper:", e));
  }
}

browser.runtime.onStartup.addListener(sweep);
browser.runtime.onInstalled.addListener(sweep);
