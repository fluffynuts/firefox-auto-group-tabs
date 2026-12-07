/**
 * Group names worth offering when someone types a group: those already used by
 * rules plus those of currently open tab groups. Group names are matched
 * exactly (see decision.js), so names differing only in case are both offered.
 */
export function groupSuggestions(rules, openGroups) {
  const names = [...rules.map((r) => r.group), ...openGroups.map((g) => g.title)]
    .map((name) => (name ?? "").trim())
    .filter(Boolean);
  const byCase = (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }) || (a < b ? -1 : a > b ? 1 : 0);
  return [...new Set(names)].sort(byCase);
}
