import { RULE_FIELDS, TYPES_BY_FIELD, cleanDomainPattern } from "./matcher.js";
import { FIELD_LABELS, TYPE_LABELS } from "./labels.js";
import { el } from "./dom.js";

export const fieldOptions = () =>
  RULE_FIELDS.map((f) => el("option", { value: f, textContent: FIELD_LABELS[f] }));

export const typeOptions = (field) =>
  TYPES_BY_FIELD[field].map((t) => el("option", { value: t, textContent: TYPE_LABELS[t] }));

/** Domain names are never case-sensitive, so the box is locked ticked for them. */
export function applyCaseRule(box, field) {
  const isDomain = field === "domain";
  box.checked = isDomain || box.checked;
  box.disabled = isDomain;
  box.title = isDomain
    ? "Domain names are never case-sensitive"
    : "Tick to ignore upper/lower case when matching";
}

/**
 * Shows what `compileRule` found wrong next to the two fields.
 * A form that has just opened passes `flagEmptyGroup: false` so an untouched group box isn't marked as an error.
 */
export function showProblems(compiled, { pattern, patternError, group, groupError }, { flagEmptyGroup = true } = {}) {
  const problem = (which) => compiled.problems?.[which] ?? "";
  patternError.textContent = problem("pattern");
  groupError.textContent = problem("group");
  pattern.ariaInvalid = problem("pattern") ? "true" : "false";
  group.ariaInvalid = problem("group") && (flagEmptyGroup || group.value !== "") ? "true" : "false";
}

/**
 * The URL bar copies as a bare domain but pastes with its scheme, so addresses
 * pasted into a domain pattern are cleaned down to the domain.
 */
export function cleanDomainPaste(input) {
  input.addEventListener("paste", (event) => {
    event.preventDefault();
    const pasted = cleanDomainPattern(event.clipboardData.getData("text"));
    input.setRangeText(pasted, input.selectionStart, input.selectionEnd, "end");
    input.dispatchEvent(new Event("input"));
  });
}

/** Cleans a typed or autofilled address when the field is left; `applies` says whether the field currently holds a domain. */
export function cleanDomainOnChange(input, applies = () => true) {
  input.addEventListener("change", () => {
    if (applies()) {
      input.value = cleanDomainPattern(input.value);
      input.dispatchEvent(new Event("input"));
    }
  });
}
