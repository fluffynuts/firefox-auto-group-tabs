import { compileRule, fieldOf } from "./matcher.js";

const DEFAULT_PORTS = { http: "80", https: "443" };
const SLASH = String.raw`(?:\\?/)`;
const AFTER_HOST = new RegExp(String.raw`^(?::([0-9]+))?(?:${SLASH}|\$)`);

/**
 * The host (and port, when determinable) every address matched by a URL regex
 * must have, or null when the regex doesn't fix them completely. Deliberately
 * conservative: it only understands `^https?://literal.host[:port]/…`, and the
 * host must be followed by `/`, `:` or `$`, because a regex that merely starts
 * with a host can still match `github.com.evil.org`.
 */
export function pinnedAddress(pattern) {
  const scheme = /^\^(https|http)(\?)?:/.exec(pattern);
  if (!scheme || (scheme[1] === "http" && scheme[2])) {
    return null;
  }
  const afterScheme = new RegExp(`^${SLASH}{2}`).exec(pattern.slice(scheme[0].length));
  if (!afterScheme) {
    return null;
  }
  let rest = pattern.slice(scheme[0].length + afterScheme[0].length);
  let host = "";
  for (;;) {
    const literal = /^[A-Za-z0-9-]/.exec(rest) ?? /^\\\./.exec(rest);
    if (!literal) {
      break;
    }
    host += literal[0] === "\\." ? "." : literal[0];
    rest = rest.slice(literal[0].length);
  }
  const after = AFTER_HOST.exec(rest);
  if (!host || !after) {
    return null;
  }
  const schemeOptional = Boolean(scheme[2]);
  return { host: host.toLowerCase(), port: after[1] ?? (schemeOptional ? undefined : DEFAULT_PORTS[scheme[1]]) };
}

/**
 * URL rules that a domain rule above them already catches the same site for,
 * so they could never be reached: Map of URL rule id to that domain rule.
 * Only reports what it can prove; title rules and anything it cannot reason
 * about are left alone.
 */
export function findShadowedRules(rules) {
  const shadowed = new Map();
  rules.forEach((rule, index) => {
    if (!rule.enabled || fieldOf(rule) !== "url" || !compileRule(rule).ok) {
      return;
    }
    const pinned = pinnedAddress(rule.pattern);
    if (!pinned) {
      return;
    }
    const blocker = rules.slice(0, index).find((above) => {
      if (!above.enabled || fieldOf(above) !== "domain") {
        return false;
      }
      const compiled = compileRule(above);
      return compiled.ok && compiled.test(pinned.host, { port: pinned.port });
    });
    if (blocker) {
      shadowed.set(rule.id, blocker);
    }
  });
  return shadowed;
}
