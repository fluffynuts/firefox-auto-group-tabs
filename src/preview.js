import { findMatchingRule, subjectOf } from "./matcher.js";
import { decideAction } from "./decision.js";

/**
 * What would happen to this tab under the given rules, using the same decision
 * the background script makes. `groups` are all tab groups across windows.
 * Status is one of: no-match, pinned, will-move, will-create, already-there, stays.
 */
export function previewTab({ tab, rules, groups, moveGroupedTabs }) {
  const rule = findMatchingRule(rules, subjectOf(tab));
  if (!rule) {
    return { status: "no-match" };
  }
  const windowGroups = groups.filter((g) => g.windowId === tab.windowId);
  const current = windowGroups.find((g) => g.id === tab.groupId);
  const described = { rule, targetGroup: rule.group, currentGroup: current?.title };
  if (tab.pinned) {
    return { ...described, status: "pinned" };
  }
  const action = decideAction({ tab, groupName: rule.group, groups: windowGroups, moveGroupedTabs });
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
