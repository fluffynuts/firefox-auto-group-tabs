export const NO_GROUP = -1;

/**
 * Decides what to do with a tab whose title matched a rule.
 * `groups` are the tab groups in the tab's own window; joining a group from
 * another window would drag the tab across windows.
 * @returns {{type: "none"} | {type: "join", groupId: number} | {type: "create"}}
 */
export function decideAction({ tab, groupName, groups, moveGroupedTabs }) {
  if (tab.pinned) {
    return { type: "none" };
  }
  const target = groups.find((g) => g.title === groupName);
  if (target && tab.groupId === target.id) {
    return { type: "none" };
  }
  if (tab.groupId !== NO_GROUP && !moveGroupedTabs) {
    return { type: "none" };
  }
  return target ? { type: "join", groupId: target.id } : { type: "create" };
}
