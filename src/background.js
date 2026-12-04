import { findMatchingRule } from "./matcher.js";
import { decideAction } from "./decision.js";
import { loadSettings } from "./settings.js";

// Tab updates arrive concurrently; without serialising, two tabs matching the
// same not-yet-existing group would each create their own copy of it.
let queue = Promise.resolve();
const enqueue = (task) => {
  queue = queue.then(task).catch((e) => console.error("tab-title-grouper:", e));
  return queue;
};

async function groupTab(tab, settings) {
  if (!tab.title) {
    return;
  }
  const rule = findMatchingRule(settings.rules, tab.title);
  if (!rule) {
    return;
  }
  const groups = await browser.tabGroups.query({ windowId: tab.windowId });
  const action = decideAction({
    tab,
    groupName: rule.group,
    groups,
    moveGroupedTabs: settings.moveGroupedTabs
  });
  if (action.type === "join") {
    await browser.tabs.group({ tabIds: [tab.id], groupId: action.groupId });
  } else if (action.type === "create") {
    const groupId = await browser.tabs.group({
      tabIds: [tab.id],
      createProperties: { windowId: tab.windowId }
    });
    await browser.tabGroups.update(groupId, { title: rule.group });
  }
}

function sweep() {
  return enqueue(async () => {
    const settings = await loadSettings();
    const tabs = await browser.tabs.query({});
    for (const tab of tabs) {
      await groupTab(tab, settings);
    }
  });
}

browser.tabs.onUpdated.addListener(
  (tabId, changeInfo, tab) => {
    enqueue(async () => groupTab(tab, await loadSettings()));
  },
  { properties: ["title"] }
);

browser.storage.onChanged.addListener((changes, area) => {
  if (area === "local") {
    sweep();
  }
});

browser.runtime.onStartup.addListener(sweep);
browser.runtime.onInstalled.addListener(sweep);

browser.action.onClicked.addListener(() => browser.runtime.openOptionsPage());
