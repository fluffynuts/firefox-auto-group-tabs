import {
  RULE_FIELDS, TYPES_BY_FIELD, compileRule, domainFromInput, fieldOf, findMatchingRule, findRuleMatchingIgnoringCase
} from "./matcher.js";
import { parseImportedRules } from "./import.js";
import { loadSettings, saveRules, saveMoveGroupedTabs, newRuleId } from "./settings.js";

const FIELD_LABELS = { title: "Tab title", domain: "Domain" };
const TYPE_LABELS = {
  startsWith: "starts with",
  contains: "contains",
  endsWith: "ends with",
  domain: "is",
  regex: "matches regex"
};
const DOMAIN_HINT = "*.example.com matches example.com and all its subdomains.";

const tbody = document.querySelector("#rules tbody");
const emptyNote = document.getElementById("empty");
const message = document.getElementById("message");
const moveGrouped = document.getElementById("moveGrouped");
const addButton = document.getElementById("add");
const tryTitle = document.getElementById("tryTitle");
const tryTitleResult = document.getElementById("tryTitleResult");
const tryDomain = document.getElementById("tryDomain");
const tryDomainResult = document.getElementById("tryDomainResult");

let rules = [];

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function trashIcon() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M2.5 4h11M6 4V2.5h4V4M4 4l.6 9h6.8L12 4M6.5 6.5v4M9.5 6.5v4");
  svg.append(path);
  return svg;
}

function say(text) {
  message.textContent = text;
}

async function persist() {
  try {
    await saveRules(rules);
    say("");
  } catch (e) {
    say(`Could not save: ${e.message}`);
  }
}

function updateAddButton() {
  const incomplete = rules.some((rule) => !compileRule(rule).ok);
  addButton.disabled = incomplete;
  addButton.title = incomplete ? "Finish or delete the rule that needs attention first" : "";
}

function describe(rule) {
  return `${FIELD_LABELS[fieldOf(rule)].toLowerCase()} ${TYPE_LABELS[rule.type]} "${rule.pattern}" → group "${rule.group}"`;
}

function renderRow(rule, index) {
  const isDomain = fieldOf(rule) === "domain";
  const save = () => persist().then(refreshTry);

  // Edits update the rule and its validation as the user types, but are only
  // saved on change (blur/Enter): every save re-sweeps open tabs, and a
  // half-typed pattern must not move tabs around.
  const track = (property, read) => (event) => {
    rule[property] = read(event.target);
    refresh();
    refreshTry();
  };
  const textField = (input, property, read) => {
    input.addEventListener("input", track(property, read));
    input.addEventListener("change", (event) => {
      track(property, read)(event);
      save();
    });
  };
  const optionField = (input, property, read) => {
    input.addEventListener("change", (event) => {
      track(property, read)(event);
      save();
    });
  };

  const fieldSelect = el("select", { ariaLabel: "Match on" },
    ...RULE_FIELDS.map((f) => el("option", { value: f, textContent: FIELD_LABELS[f] })));
  fieldSelect.value = fieldOf(rule);
  fieldSelect.addEventListener("change", () => {
    rule.field = fieldSelect.value;
    if (!TYPES_BY_FIELD[rule.field].includes(rule.type)) {
      rule.type = TYPES_BY_FIELD[rule.field][0];
    }
    render();
    save();
  });

  const typeSelect = el("select", { ariaLabel: "Condition" },
    ...TYPES_BY_FIELD[fieldOf(rule)].map((t) => el("option", { value: t, textContent: TYPE_LABELS[t] })));
  typeSelect.value = rule.type;
  optionField(typeSelect, "type", (n) => n.value);

  const pattern = el("input", {
    type: "text",
    value: rule.pattern,
    ariaLabel: "Pattern",
    placeholder: isDomain && rule.type === "domain" ? "example.com" : ""
  });
  textField(pattern, "pattern", (n) => n.value);

  const group = el("input", { type: "text", value: rule.group, ariaLabel: "Group name" });
  textField(group, "group", (n) => n.value.trim());

  const enabled = el("input", { type: "checkbox", checked: rule.enabled, title: "Enabled" });
  optionField(enabled, "enabled", (n) => n.checked);

  const caseBox = el("input", {
    type: "checkbox",
    checked: isDomain || !rule.caseSensitive,
    disabled: isDomain,
    title: isDomain
      ? "Domain names are never case-sensitive"
      : "Tick to ignore upper/lower case when matching"
  });
  optionField(caseBox, "caseSensitive", (n) => !n.checked);

  const up = el("button", { textContent: "↑", title: "Move up", disabled: index === 0 });
  up.addEventListener("click", () => move(index, -1));
  const down = el("button", { textContent: "↓", title: "Move down", disabled: index === rules.length - 1 });
  down.addEventListener("click", () => move(index, 1));
  const del = el("button", { title: "Delete rule", ariaLabel: "Delete rule" }, trashIcon());
  del.addEventListener("click", () => {
    rules.splice(index, 1);
    render();
    save();
  });

  const patternError = el("p", { className: "error" });
  const groupError = el("p", { className: "error" });
  const row = el("tr", {},
    el("td", {}, enabled),
    el("td", {}, fieldSelect),
    el("td", {}, typeSelect),
    el("td", {}, pattern,
      isDomain && rule.type === "domain" ? el("p", { className: "hint small", textContent: DOMAIN_HINT }) : "",
      patternError),
    el("td", {}, caseBox),
    el("td", {}, group, groupError),
    el("td", { className: "row-actions" }, up, down, del));

  function refresh() {
    const compiled = compileRule(rule);
    const problem = (field) => (!compiled.ok && compiled.invalid === field ? compiled.error : "");
    patternError.textContent = problem("pattern");
    groupError.textContent = problem("group");
    pattern.ariaInvalid = problem("pattern") ? "true" : "false";
    group.ariaInvalid = problem("group") ? "true" : "false";
    row.classList.toggle("disabled", !rule.enabled);
    updateAddButton();
  }
  refresh();
  return row;
}

function move(index, delta) {
  const [rule] = rules.splice(index, 1);
  rules.splice(index + delta, 0, rule);
  render();
  persist().then(refreshTry);
}

function render() {
  tbody.replaceChildren(...rules.map(renderRow));
  emptyNote.hidden = rules.length > 0;
  updateAddButton();
}

function explainNoMatch(subject, kind, rulesOfKind) {
  const nearMiss = findRuleMatchingIgnoringCase(rulesOfKind, subject);
  return nearMiss
    ? `No rule matches, but ${describe(nearMiss)} would if "Case-insensitive" were ticked.`
    : `No ${kind} rule matches this ${kind}.`;
}

function refreshOneTry(input, output, field, subject) {
  if (!input.value.trim()) {
    output.textContent = "";
    return;
  }
  const rulesOfKind = rules.filter((r) => fieldOf(r) === field);
  const rule = findMatchingRule(rulesOfKind, subject);
  output.textContent = rule
    ? `Matches: ${describe(rule)}`
    : explainNoMatch(subject, field === "title" ? "title" : "domain", rulesOfKind);
}

function refreshTry() {
  refreshOneTry(tryTitle, tryTitleResult, "title", { title: tryTitle.value });
  refreshOneTry(tryDomain, tryDomainResult, "domain", { domain: domainFromInput(tryDomain.value) });
}

addButton.addEventListener("click", () => {
  rules.push({ id: newRuleId(), field: "title", type: "startsWith", pattern: "", group: "", caseSensitive: false, enabled: true });
  render();
  tbody.lastElementChild.querySelector('input[aria-label="Pattern"]').focus();
});

moveGrouped.addEventListener("change", async () => {
  try {
    await saveMoveGroupedTabs(moveGrouped.checked);
    say("");
  } catch (e) {
    say(`Could not save: ${e.message}`);
  }
});

tryTitle.addEventListener("input", refreshTry);
tryDomain.addEventListener("input", refreshTry);

document.getElementById("export").addEventListener("click", () => {
  const json = JSON.stringify({ rules: rules.map(({ id, ...rest }) => rest) }, null, 2);
  const link = el("a", {
    href: URL.createObjectURL(new Blob([json], { type: "application/json" })),
    download: "auto-tab-grouper-rules.json"
  });
  link.click();
  URL.revokeObjectURL(link.href);
});

document.getElementById("import").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) {
    return;
  }
  try {
    const { imported, skipped } = parseImportedRules(JSON.parse(await file.text()), newRuleId);
    rules.push(...imported);
    render();
    await persist();
    refreshTry();
    say(`Imported ${imported.length} rule(s)` + (skipped ? `; skipped ${skipped} malformed.` : "."));
  } catch (e) {
    say(`Could not import: ${e.message}`);
  }
});

const settings = await loadSettings();
rules = settings.rules;
moveGrouped.checked = settings.moveGroupedTabs;
render();
