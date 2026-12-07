import { SEEN } from "./firstload.js";
import { matchTab, placementFor } from "./placement.js";

/**
 * What would happen to this tab under the given rules, using the same decision
 * the background script makes. `groups` are all tab groups across windows.
 * Status is one of: no-match, pinned, will-move, will-create, already-there, stays.
 */
export function previewTab({ tab, rules, groups, moveGroupedTabs }) {
  // Open tabs are not first loads, so URL rules do not apply to them (as in a sweep).
  const { rule } = matchTab({ tab, state: { [tab.id]: SEEN }, rules });
  if (!rule) {
    return { status: "no-match" };
  }
  const { action, windowGroups } = placementFor({ tab, rule, groups, moveGroupedTabs });
  const current = windowGroups.find((g) => g.id === tab.groupId);
  const described = { rule, targetGroup: rule.group, currentGroup: current?.title };
  if (tab.pinned) {
    return { ...described, status: "pinned" };
  }
  if (action.type === "join") {
    return { ...described, status: "will-move" };
  }
  if (action.type === "create") {
    return { ...described, status: "will-create" };
  }
  return { ...described, status: current?.title === rule.group ? "already-there" : "stays" };
}

/**
 * Previews every tab. `entries` are the tabs a rule matches, in order; `all` is every
 * tab in order (non-matching ones have status "no-match"); `unmatched` counts those.
 */
export function previewTabs({ tabs, rules, groups, moveGroupedTabs }) {
  const all = tabs.map((tab) => ({ tab, ...previewTab({ tab, rules, groups, moveGroupedTabs }) }));
  const entries = all.filter((entry) => entry.status !== "no-match");
  return { entries, all, unmatched: all.length - entries.length };
}
