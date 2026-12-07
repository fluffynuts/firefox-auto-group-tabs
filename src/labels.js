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

/** Shown on a URL rule that a rule above it already catches the same tabs for. */
export function shadowWarning(blocker) {
  return `⚠️ This rule never takes effect: ${ruleSummary(blocker)}, above it, already catches these tabs. Move this rule above it.`;
}
