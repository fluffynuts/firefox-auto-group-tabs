import { compileRule, fieldOf, parseDomainPattern } from "./matcher.js";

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

const METACHARACTERS = String.raw`\^$.*+?()[]{}|`;
const QUANTIFIERS = "*+?{";

/**
 * Reads the single-character atoms a regex starts with after `^`: a plain
 * character, an escaped metacharacter or slash (both literal), or an unescaped
 * `.` (any character), each noting whether a quantifier follows it. Stops at
 * anything else, such as a class, group or escape sequence. Returns
 * { atoms, rest } where `rest` is the unread text.
 */
function leadingAtoms(pattern, limit = Infinity) {
  const atoms = [];
  let i = 1;
  while (i < pattern.length && atoms.length < limit) {
    const c = pattern[i];
    if (c === "\\") {
      const escaped = pattern[i + 1];
      if (escaped === undefined || !(METACHARACTERS.includes(escaped) || escaped === "/")) {
        break;
      }
      i += 2;
      atoms.push({ char: escaped, any: false, quantified: QUANTIFIERS.includes(pattern[i] ?? "") });
    } else if (c === ".") {
      i++;
      atoms.push({ char: ".", any: true, quantified: QUANTIFIERS.includes(pattern[i] ?? "") });
    } else if (METACHARACTERS.includes(c)) {
      break;
    } else {
      i++;
      atoms.push({ char: c, any: false, quantified: QUANTIFIERS.includes(pattern[i] ?? "") });
    }
  }
  return { atoms, rest: pattern.slice(i) };
}

/**
 * The atoms a URL regex is nothing more than a prefix of (`^https://github.com/`
 * and `^https://github.com/.*` give the same), or null when it is anything else.
 */
function prefixAtoms(pattern) {
  if (!pattern.startsWith("^")) {
    return null;
  }
  const body = pattern.replace(/(?<!\\)\.\*\$?$/, "");
  const { atoms, rest } = leadingAtoms(body);
  return rest === "" ? atoms : null;
}

/** Every address `below` matches is one `above` matches too, for two URL rules. */
function urlCoversUrl(above, below) {
  if (above.caseSensitive && !below.caseSensitive) {
    return false;
  }
  if (above.pattern === below.pattern) {
    return true;
  }
  const prefix = prefixAtoms(above.pattern);
  if (prefix === null || prefix.length === 0 || !below.pattern.startsWith("^") || below.pattern.includes("|")) {
    return false;
  }
  const { atoms } = leadingAtoms(below.pattern, prefix.length);
  // A quantifier after a compared atom could repeat or drop it.
  if (atoms.length < prefix.length || atoms.some((atom) => atom.quantified)) {
    return false;
  }
  const fold = (char) => (above.caseSensitive ? char : char.toLowerCase());
  return prefix.every((high, i) => high.any || (!atoms[i].any && fold(atoms[i].char) === fold(high.char)));
}

/** Every address `below` matches is on a host `above` matches, for a domain rule above a URL rule. */
function domainCoversUrl(above, below) {
  const pinned = pinnedAddress(below.pattern);
  const compiled = compileRule(above);
  return pinned !== null && compiled.ok && compiled.test(pinned.host, { port: pinned.port });
}

/** Every host (and port) `below` matches is one `above` matches, for two domain rules. */
function domainCoversDomain(above, below) {
  if (above.type === "regex") {
    if (below.type === "regex") {
      return above.pattern === below.pattern;
    }
    // A regex sees only the host name, so a plain host is covered whatever its port.
    const lower = parseDomainPattern(below.pattern);
    return !lower.subdomains && compileRule(above).test(lower.base);
  }
  if (below.type === "regex") {
    return false;
  }
  const high = parseDomainPattern(above.pattern);
  const low = parseDomainPattern(below.pattern);
  const hostCovered = high.subdomains
    ? low.base === high.base || low.base.endsWith(`.${high.base}`)
    : !low.subdomains && low.base === high.base;
  return hostCovered && (high.port === undefined || high.port === low.port);
}

// What each kind of rule can be shadowed by, from the kind of rule above it.
const COVERS = {
  url: { domain: domainCoversUrl, url: urlCoversUrl },
  domain: { domain: domainCoversDomain }
};

/**
 * Rules that a rule above them already catches everything for, so they could
 * never be reached: Map of rule id to the first rule above that makes it so.
 * Only reports what it can prove; title rules and anything it cannot reason
 * about are left alone.
 */
export function findShadowedRules(rules) {
  const shadowed = new Map();
  rules.forEach((rule, index) => {
    const coverers = COVERS[fieldOf(rule)];
    if (!rule.enabled || !coverers || !compileRule(rule).ok) {
      return;
    }
    const blocker = rules.slice(0, index).find((above) =>
      above.enabled && compileRule(above).ok && coverers[fieldOf(above)]?.(above, rule));
    if (blocker) {
      shadowed.set(rule.id, blocker);
    }
  });
  return shadowed;
}
