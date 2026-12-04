export const RULE_TYPES = ["startsWith", "contains", "endsWith", "regex"];

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const sourceFor = {
  startsWith: (p) => `^${escapeRegex(p)}`,
  contains: (p) => escapeRegex(p),
  endsWith: (p) => `${escapeRegex(p)}$`,
  regex: (p) => p
};

/**
 * Validates a rule and compiles it to a title predicate.
 * Returns { ok: true, test } or { ok: false, error }; never throws.
 */
export function compileRule(rule) {
  if (!RULE_TYPES.includes(rule.type)) {
    return { ok: false, error: `Unknown rule type "${rule.type}"` };
  }
  if (!rule.pattern) {
    return { ok: false, error: "Pattern is required" };
  }
  if (!rule.group || !rule.group.trim()) {
    return { ok: false, error: "Group name is required" };
  }
  try {
    const re = new RegExp(sourceFor[rule.type](rule.pattern), rule.caseSensitive ? "" : "i");
    return { ok: true, test: (title) => re.test(title) };
  } catch (e) {
    return { ok: false, error: `Invalid regular expression: ${e.message}` };
  }
}

/** First enabled, valid rule (in list order) whose pattern matches the title. */
export function findMatchingRule(rules, title) {
  return rules.find((rule) => {
    if (!rule.enabled) {
      return false;
    }
    const compiled = compileRule(rule);
    return compiled.ok && compiled.test(title);
  });
}

/** For explaining a non-match: the first enabled rule that would match if case were ignored. */
export function findRuleMatchingIgnoringCase(rules, title) {
  return rules.find((rule) => {
    const compiled = compileRule({ ...rule, caseSensitive: false });
    return rule.enabled && compiled.ok && compiled.test(title);
  });
}
