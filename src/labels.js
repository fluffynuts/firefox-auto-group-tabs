export const FIELD_LABELS = { title: "Tab title", domain: "Domain", url: "URL" };

export const TYPE_LABELS = {
  startsWith: "starts with",
  contains: "contains",
  endsWith: "ends with",
  domain: "is",
  regex: "matches regex"
};

/** What a rule matches, as a phrase: `domain is "*.example.com"`. */
export function ruleSummary(rule) {
  return `${FIELD_LABELS[rule.field ?? "title"].toLowerCase()} ${TYPE_LABELS[rule.type]} "${rule.pattern}"`;
}

/** Result line for something a rule caught: the outcome first, the reason in brackets. */
export function matchLine(text, rule) {
  return `${text} → group "${rule.group}" (${ruleSummary(rule)})`;
}

export function nearMissText(rule) {
  return `no rule matches, but ${ruleSummary(rule)} would if "Case-insensitive" were ticked`;
}

/**
 * Shown on a rule that a rule above it already catches the same tabs for.
 * When both send tabs to the same group the rule is merely redundant; when the
 * groups differ it can never act. Either way the person may have meant another
 * group, so the rule is flagged rather than skipped.
 */
export function shadowWarning(blocker, rule) {
  const reason = `${ruleSummary(blocker)}, above it, already catches these tabs`;
  return blocker.group === rule.group
    ? `⚠️ This rule is redundant: ${reason}, and sends them to the same group. If you meant another group, check the group name or move this rule above it.`
    : `⚠️ This rule never takes effect: ${reason}. Move this rule above it.`;
}
