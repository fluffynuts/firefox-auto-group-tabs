import { forget, markSeen } from "./firstload.js";
import { matchTab, placementFor } from "./placement.js";
import { loadSettings } from "./settings.js";

// Tab updates arrive concurrently; without serialising, two tabs matching the
// same not-yet-existing group would each create their own copy of it.
let queue = Promise.resolve();
const enqueue = (task) => {
  queue = queue.then(task).catch((e) => console.error("auto-tab-grouper:", e));
  return queue;
};

// Which tabs have already had their first web page evaluated (see firstload.js).
// Kept in storage.session, not in a variable, because the background page can be
// suspended between events; session storage is cleared when the browser restarts,
// which is when tab ids stop being meaningful.
const STATE_KEY = "tabState";
const loadState = async () => (await browser.storage.session.get(STATE_KEY))[STATE_KEY] ?? {};
const saveState = (state) => browser.storage.session.set({ [STATE_KEY]: state });

async function groupTab(tab, settings) {
  const state = await loadState();
  const { rule, nextState } = matchTab({ tab, state, rules: settings.rules });
  // Saved before placing the tab: if placing fails the tab still counts as evaluated.
  if (nextState !== state) {
    await saveState(nextState);
  }
  if (!rule) {
    return;
  }
  const groups = await browser.tabGroups.query({ windowId: tab.windowId });
  const { action } = placementFor({ tab, rule, groups, moveGroupedTabs: settings.moveGroupedTabs });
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
    // Tabs already open are never "first loads": URL rules do not sweep them.
    await saveState(markSeen(await loadState(), tabs));
    for (const tab of tabs) {
      await groupTab(tab, settings);
    }
  });
}

browser.tabs.onUpdated.addListener(
  (tabId, changeInfo, tab) => {
    enqueue(async () => groupTab(tab, await loadSettings()));
  },
  { properties: ["title", "url"] }
);

browser.tabs.onRemoved.addListener((tabId) => {
  enqueue(async () => saveState(forget(await loadState(), tabId)));
});

browser.storage.onChanged.addListener((changes, area) => {
  if (area === "local") {
    sweep();
  }
});

browser.runtime.onStartup.addListener(sweep);
browser.runtime.onInstalled.addListener(sweep);

browser.action.onClicked.addListener(() => browser.runtime.openOptionsPage());
