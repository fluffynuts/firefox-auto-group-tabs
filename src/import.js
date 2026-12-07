import { RULE_FIELDS, TYPES_BY_FIELD } from "./matcher.js";

/**
 * Turns the parsed contents of an exported rules file into fresh rules.
 * Files written before domain rules existed have no `field`: those are title rules.
 * Malformed entries are skipped and counted; a file that is not a list of rules throws.
 */
export function parseImportedRules(raw, newId) {
  const list = Array.isArray(raw) ? raw : raw?.rules;
  if (!Array.isArray(list)) {
    throw new Error("expected a list of rules");
  }
  const isValid = (r) => {
    if (!r) {
      return false;
    }
    const field = r.field ?? "title";
    return RULE_FIELDS.includes(field)
      && TYPES_BY_FIELD[field].includes(r.type)
      && typeof r.pattern === "string"
      && typeof r.group === "string";
  };
  const valid = list.filter(isValid);
  const imported = valid.map((r) => ({
    id: newId(),
    field: r.field ?? "title",
    type: r.type,
    pattern: r.pattern,
    group: r.group.trim(),
    caseSensitive: r.caseSensitive === true,
    enabled: r.enabled !== false
  }));
  return { imported, skipped: list.length - valid.length };
}

/** The text of an exported rules file: ids are left out, as importing gives every rule a fresh one. */
export function serializeRules(rules) {
  return JSON.stringify({ rules: rules.map(({ id, ...rest }) => rest) }, null, 2);
}
