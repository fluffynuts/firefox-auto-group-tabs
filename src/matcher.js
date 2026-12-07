export const TITLE_TYPES = ["startsWith", "contains", "endsWith", "regex"];
export const DOMAIN_TYPES = ["domain", "regex"];
export const URL_TYPES = ["regex"];
export const TYPES_BY_FIELD = { title: TITLE_TYPES, domain: DOMAIN_TYPES, url: URL_TYPES };
export const RULE_FIELDS = Object.keys(TYPES_BY_FIELD);

export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const titleSource = {
  startsWith: (p) => `^${escapeRegex(p)}`,
  contains: (p) => escapeRegex(p),
  endsWith: (p) => `${escapeRegex(p)}$`,
  regex: (p) => p
};

export const fieldOf = (rule) => rule.field ?? "title";

/**
 * The subject to evaluate a tab against. The full address is offered only on a
 * tab's first load: URL rules place tabs that are opened on a page, and must
 * not move a tab because you followed a link within it.
 */
export function evaluationSubject(tab, firstLoad) {
  const subject = subjectOf(tab);
  return firstLoad && subject.domain ? { ...subject, url: tab.url } : subject;
}

const DEFAULT_PORTS = { "http:": "80", "https:": "443" };

/** The values a rule can be matched against, taken from a browser tab. */
export function subjectOf(tab) {
  return { title: tab.title ?? "", ...webAddressParts(tab.url) };
}

// Only web pages have a meaningful domain; about:, file: and extension pages
// must never match a domain rule. The port is the effective one: Firefox
// reports it empty for a scheme's default, but a rule that names that port
// explicitly must still match.
function webAddressParts(url) {
  try {
    const parsed = new URL(url);
    const defaultPort = DEFAULT_PORTS[parsed.protocol];
    return defaultPort === undefined
      ? { domain: "", port: "" }
      : { domain: parsed.hostname, port: parsed.port || defaultPort };
  } catch {
    return { domain: "", port: "" };
  }
}

/** The host as a person would write it: with the port only when it isn't the scheme's default. */
export function hostOf(url) {
  const { domain, port } = webAddressParts(url);
  if (!domain) {
    return "";
  }
  const parsed = new URL(url);
  return parsed.port ? `${domain}:${port}` : domain;
}

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;

/** Turns what a user typed or pasted (a bare domain, host:port, or a full address) into a hostname. */
export function domainFromInput(text) {
  return subjectFromAddress(text).domain;
}

/** Like subjectOf, for text typed into a try box; a bare host has no scheme, so only an explicit port is known. */
export function subjectFromAddress(text) {
  const trimmed = text.trim();
  if (SCHEME.test(trimmed)) {
    const { domain, port } = webAddressParts(trimmed);
    return { domain, port };
  }
  const [domain, port = ""] = trimmed.toLowerCase().split(":");
  return { domain, port };
}

/** Reduces a pasted address (scheme, credentials, path, query) to the domain[:port] a domain rule expects. */
export function cleanDomainPattern(text) {
  const withoutScheme = text.trim().replace(SCHEME, "");
  const authority = withoutScheme.split(/[/?#]/)[0];
  return authority.slice(authority.lastIndexOf("@") + 1).toLowerCase();
}

const PORT = /^[1-9][0-9]{0,4}$/;
const DOMAIN_ERROR = "Enter just a domain such as example.com, or *.example.com to include its subdomains, optionally followed by :port; use \"matches regex\" for anything else";

/** `[*.]host[:port]` as { base, subdomains, port }, or null when it isn't one. */
export function parseDomainPattern(pattern) {
  const [host, port, ...extra] = pattern.trim().toLowerCase().split(":");
  const subdomains = host.startsWith("*.");
  const base = subdomains ? host.slice(2) : host;
  const portInvalid = port !== undefined && (!PORT.test(port) || Number(port) > 65535);
  if (!base || /[^a-z0-9.-]/.test(base) || extra.length > 0 || portInvalid) {
    return null;
  }
  return { base, subdomains, port };
}

function compileDomain(pattern) {
  const parsed = parseDomainPattern(pattern);
  if (!parsed) {
    return { ok: false, invalid: "pattern", error: DOMAIN_ERROR };
  }
  const { base, subdomains, port } = parsed;
  const hostMatches = subdomains
    ? (domain) => domain === base || domain.endsWith(`.${base}`)
    : (domain) => domain === base;
  const test = (domain, subject = {}) => hostMatches(domain) && (port === undefined || subject.port === port);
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
    // A blank new rule asks for one thing at a time.
    return { ok: false, invalid: "pattern", error: "Pattern is required", problems: { pattern: "Pattern is required" } };
  }
  const compiledPattern = compilePattern(rule, field);
  const groupProblem = !rule.group || !rule.group.trim() ? "Group name is required" : "";
  if (compiledPattern.ok && !groupProblem) {
    return compiledPattern;
  }
  // Both inputs are checked, so a bad pattern shows up while the group is still empty.
  const problems = {};
  if (!compiledPattern.ok) {
    problems.pattern = compiledPattern.error;
  }
  if (groupProblem) {
    problems.group = groupProblem;
  }
  const invalid = problems.pattern ? "pattern" : "group";
  return { ok: false, invalid, error: problems[invalid], problems };
}

function compilePattern(rule, field) {
  if (field === "domain") {
    // Hostnames are always lower-case, so case sensitivity does not apply.
    return rule.type === "domain" ? compileDomain(rule.pattern) : compileRegex(rule.pattern, true);
  }
  return compileRegex(titleSource[rule.type](rule.pattern), !rule.caseSensitive);
}

function matchesSubject(rule, subject) {
  const compiled = compileRule(rule);
  const value = subject[fieldOf(rule)];
  return compiled.ok && Boolean(value) && compiled.test(value, subject);
}

/** First enabled, valid rule (in list order) matching the subject's title or domain. */
export function findMatchingRule(rules, subject) {
  return rules.find((rule) => rule.enabled && matchesSubject(rule, subject));
}

/** For explaining a non-match: the first enabled rule that would match if case were ignored. */
export function findRuleMatchingIgnoringCase(rules, subject) {
  return rules.find((rule) => rule.enabled && matchesSubject({ ...rule, caseSensitive: false }, subject));
}
