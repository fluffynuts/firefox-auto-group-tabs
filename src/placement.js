import { evaluationSubject, findMatchingRule } from "./matcher.js";
import { planTab, recordTab } from "./firstload.js";
import { decideAction } from "./decision.js";

/*
 * What happens to a tab, in two pure steps shared by the background script
 * (which acts on the result) and the options page's preview (which only
 * describes it), so the two cannot drift apart.
 */

/**
 * Step 1: the rule that applies to this tab now, if any, and the first-load state
 * to keep afterwards. `nextState` is the very same object when nothing changed.
 */
export function matchTab({ tab, state, rules }) {
  const plan = planTab(state, tab);
  if (plan.skip) {
    return { rule: undefined, nextState: state };
  }
  const rule = findMatchingRule(rules, evaluationSubject(tab, plan.firstLoad));
  return { rule, nextState: recordTab(state, tab, { firstLoad: plan.firstLoad, rule }) };
}

/**
 * Step 2: what to do with a tab a rule matched. Only the tab's own window's
 * groups count: joining one in another window would drag the tab across windows.
 */
export function placementFor({ tab, rule, groups, moveGroupedTabs }) {
  const windowGroups = groups.filter((g) => g.windowId === tab.windowId);
  const action = decideAction({ tab, groupName: rule.group, groups: windowGroups, moveGroupedTabs });
  return { action, windowGroups };
}
