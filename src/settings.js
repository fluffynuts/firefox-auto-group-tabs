// storage.local, not storage.sync: Firefox's sync storage depends on the user
// having Firefox Sync (with add-ons ticked) and the sync feature not disabled;
// rules are moved between devices with the options page's export/import.
const RULES_KEY = "rules";
const MOVE_GROUPED_KEY = "moveGroupedTabs";

export async function loadSettings() {
  const stored = await browser.storage.local.get([RULES_KEY, MOVE_GROUPED_KEY]);
  return {
    rules: stored[RULES_KEY] ?? [],
    moveGroupedTabs: stored[MOVE_GROUPED_KEY] === true
  };
}

export function saveRules(rules) {
  return browser.storage.local.set({ [RULES_KEY]: rules });
}

export function saveMoveGroupedTabs(value) {
  return browser.storage.local.set({ [MOVE_GROUPED_KEY]: value });
}

export function newRuleId() {
  return crypto.randomUUID();
}
