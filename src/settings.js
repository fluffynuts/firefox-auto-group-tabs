// Each rule is stored under its own key because storage.sync caps a single
// item at 8 KB; one array of rules would hit that long before the 100 KB total.
const RULE_PREFIX = "rule:";
const ORDER_KEY = "order";
const MOVE_GROUPED_KEY = "moveGroupedTabs";

export async function loadSettings() {
  const all = await browser.storage.sync.get(null);
  const order = all[ORDER_KEY] ?? [];
  const rules = order.map((id) => all[RULE_PREFIX + id]).filter(Boolean);
  return { rules, moveGroupedTabs: all[MOVE_GROUPED_KEY] === true };
}

export async function saveRules(rules) {
  const existing = await browser.storage.sync.get(null);
  const keep = new Set(rules.map((r) => RULE_PREFIX + r.id));
  const stale = Object.keys(existing).filter((k) => k.startsWith(RULE_PREFIX) && !keep.has(k));
  const items = { [ORDER_KEY]: rules.map((r) => r.id) };
  for (const rule of rules) {
    items[RULE_PREFIX + rule.id] = rule;
  }
  await browser.storage.sync.set(items);
  if (stale.length > 0) {
    await browser.storage.sync.remove(stale);
  }
}

export function saveMoveGroupedTabs(value) {
  return browser.storage.sync.set({ [MOVE_GROUPED_KEY]: value });
}

export function newRuleId() {
  return crypto.randomUUID();
}
