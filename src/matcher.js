export const TITLE_TYPES = ["startsWith", "contains", "endsWith", "regex"];
export const DOMAIN_TYPES = ["domain", "regex"];
export const TYPES_BY_FIELD = { title: TITLE_TYPES, domain: DOMAIN_TYPES };
export const RULE_FIELDS = Object.keys(TYPES_BY_FIELD);

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const titleSource = {
  startsWith: (p) => `^${escapeRegex(p)}`,
  contains: (p) => escapeRegex(p),
  endsWith: (p) => `${escapeRegex(p)}$`,
  regex: (p) => p
};

export const fieldOf = (rule) => rule.field ?? "title";

/** The values a rule can be matched against, taken from a browser tab. */
export function subjectOf(tab) {
  return { title: tab.title ?? "", domain: hostnameOf(tab.url) };
}

// Only web pages have a meaningful domain; about:, file: and extension pages
// must never match a domain rule.
function hostnameOf(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.hostname : "";
  } catch {
    return "";
  }
}

/** Turns what a user typed or pasted (a bare domain or a full address) into a hostname. */
export function domainFromInput(text) {
  const trimmed = text.trim();
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? hostnameOf(trimmed) : trimmed.toLowerCase();
}

function compileDomain(pattern) {
  const host = pattern.trim().toLowerCase();
  const subdomains = host.startsWith("*.");
  const base = subdomains ? host.slice(2) : host;
  if (!base || /[^a-z0-9.-]/.test(base)) {
    return {
      ok: false,
      invalid: "pattern",
      error: "Enter just a domain such as example.com, or *.example.com to include its subdomains; use \"matches regex\" for anything else"
    };
  }
  const test = subdomains
    ? (domain) => domain === base || domain.endsWith(`.${base}`)
    : (domain) => domain === base;
  return { ok: true, test };
}

function compileRegex(source, ignoreCase) {
  try {
    const re = new RegExp(source, ignoreCase ? "i" : "");
    return { ok: true, test: (value) => re.test(value) };
  } catch (e) {
    return { ok: false, invalid: "pattern", error: `Invalid regular expression: ${e.message}` };
  }
}

/**
 * Validates a rule and compiles it to a predicate over the rule's field.
 * Returns { ok: true, test } or { ok: false, error }; never throws.
 */
export function compileRule(rule) {
  const field = fieldOf(rule);
  if (!RULE_FIELDS.includes(field)) {
    return { ok: false, invalid: "type", error: `Unknown field "${field}"` };
  }
  if (!TYPES_BY_FIELD[field].includes(rule.type)) {
    return { ok: false, invalid: "type", error: `Unknown rule type "${rule.type}" for ${field}` };
  }
  if (!rule.pattern) {
    return { ok: false, invalid: "pattern", error: "Pattern is required" };
  }
  if (!rule.group || !rule.group.trim()) {
    return { ok: false, invalid: "group", error: "Group name is required" };
  }
  if (field === "domain") {
    // Hostnames are always lower-case, so case sensitivity does not apply.
    return rule.type === "domain" ? compileDomain(rule.pattern) : compileRegex(rule.pattern, true);
  }
  return compileRegex(titleSource[rule.type](rule.pattern), !rule.caseSensitive);
}

function matchesSubject(rule, subject) {
  const compiled = compileRule(rule);
  const value = subject[fieldOf(rule)];
  return compiled.ok && Boolean(value) && compiled.test(value);
}

/** First enabled, valid rule (in list order) matching the subject's title or domain. */
export function findMatchingRule(rules, subject) {
  return rules.find((rule) => rule.enabled && matchesSubject(rule, subject));
}

/** For explaining a non-match: the first enabled rule that would match if case were ignored. */
export function findRuleMatchingIgnoringCase(rules, subject) {
  return rules.find((rule) => rule.enabled && matchesSubject({ ...rule, caseSensitive: false }, subject));
}
