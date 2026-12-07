import {
  RULE_FIELDS, TYPES_BY_FIELD, cleanDomainPattern, compileRule, fieldOf, findMatchingRule, findRuleMatchingIgnoringCase, hostOf, subjectFromAddress
} from "./matcher.js";
import { parseImportedRules } from "./import.js";
import { previewTabs } from "./preview.js";
import { EXAMPLES } from "./examples.js";
import { groupSuggestions } from "./groups.js";
import { setUpTabDialog } from "./tabdialog.js";
import { FIELD_LABELS, TYPE_LABELS, matchLine, nearMissText, shadowWarning } from "./labels.js";
import { findShadowedRules } from "./shadowing.js";
import { loadSettings, saveRules, saveMoveGroupedTabs, newRuleId } from "./settings.js";

const tbody = document.querySelector("#rules tbody");
const emptyNote = document.getElementById("empty");
const message = document.getElementById("message");
const moveGrouped = document.getElementById("moveGrouped");
const addButton = document.getElementById("add");
const domainHelp = document.getElementById("domainHelp");
const groupNames = document.getElementById("groupNames");
const urlHelp = document.getElementById("urlHelp");
const darkMode = document.getElementById("darkMode");
const previewButton = document.getElementById("previewButton");
const previewSummary = document.getElementById("previewSummary");
const previewTable = document.getElementById("previewTable");
const previewBody = document.getElementById("previewBody");
const showUnmatched = document.getElementById("showUnmatched");
const tryTitle = document.getElementById("tryTitle");
const tryTitleResult = document.getElementById("tryTitleResult");
const tryDomain = document.getElementById("tryDomain");
const tryDomainResult = document.getElementById("tryDomainResult");

let rules = [];
let openGroupList = [];
let warningCells = new Map();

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

function renderRow(rule, index) {
  const isDomain = fieldOf(rule) === "domain";
  const save = () => persist().then(() => {
    refreshGroupSuggestions();
    refreshTry();
  });

  // Edits update the rule and its validation as the user types, but are only
  // saved on change (blur/Enter): every save re-sweeps open tabs, and a
  // half-typed pattern must not move tabs around.
  const track = (property, read) => (event) => {
    rule[property] = read(event.target);
    refresh();
    refreshShadowWarnings();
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
    spellcheck: false,
    placeholder: isDomain && rule.type === "domain" ? "example.com or *.example.com" : fieldOf(rule) === "url" ? "^https://github\\.com/.+/pull/" : ""
  });
  if (isDomain && rule.type === "domain") {
    // The URL bar copies as a bare domain but pastes with its scheme.
    pattern.addEventListener("paste", (event) => {
      event.preventDefault();
      const pasted = cleanDomainPattern(event.clipboardData.getData("text"));
      pattern.setRangeText(pasted, pattern.selectionStart, pattern.selectionEnd, "end");
      pattern.dispatchEvent(new Event("input"));
    });
    pattern.addEventListener("change", () => {
      pattern.value = cleanDomainPattern(pattern.value);
      pattern.dispatchEvent(new Event("input"));
    });
  }

  textField(pattern, "pattern", (n) => n.value);

  const group = el("input", { type: "text", value: rule.group, ariaLabel: "Group name" });
  group.setAttribute("list", "groupNames");
  group.autocomplete = "off";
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
  const shadowNote = el("p", { className: "warning" });
  warningCells.set(rule.id, shadowNote);
  const groupError = el("p", { className: "error" });
  const row = el("tr", {},
    el("td", {}, enabled),
    el("td", {}, fieldSelect),
    el("td", {}, typeSelect),
    el("td", {}, pattern, patternError, shadowNote),
    el("td", {}, caseBox),
    el("td", {}, group, groupError),
    el("td", { className: "row-actions" }, up, down, del));

  function refresh() {
    const compiled = compileRule(rule);
    const problem = (field) => compiled.problems?.[field] ?? "";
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

function refreshGroupSuggestions() {
  groupNames.replaceChildren(...groupSuggestions(rules, openGroupList).map((name) => el("option", { value: name })));
}

// Whether a rule can ever be reached depends on the rules above it, so after any
// change every row's warning is recomputed, not just the edited row's.
function refreshShadowWarnings() {
  const shadowed = findShadowedRules(rules);
  for (const rule of rules) {
    const blocker = shadowed.get(rule.id);
    const cell = warningCells.get(rule.id);
    if (cell) {
      cell.textContent = blocker ? shadowWarning(blocker) : "";
    }
  }
}

function render() {
  refreshGroupSuggestions();
  warningCells = new Map();
  tbody.replaceChildren(...rules.map(renderRow));
  refreshShadowWarnings();
  emptyNote.hidden = rules.length > 0;
  domainHelp.hidden = !rules.some((rule) => fieldOf(rule) === "domain");
  urlHelp.hidden = !rules.some((rule) => fieldOf(rule) === "url");
  updateAddButton();
}

function explainNoMatch(subject, kind, rulesOfKind) {
  const nearMiss = findRuleMatchingIgnoringCase(rulesOfKind, subject);
  return nearMiss ? nearMissText(nearMiss) : `no ${kind} rule matches`;
}

function showLines(input, output, field, subjectOf) {
  const lines = input.value.split("\n").map((line) => line.trim()).filter(Boolean);
  const rulesOfKind = rules.filter((r) => fieldOf(r) === field);
  output.replaceChildren(...lines.map((line) => {
    const subject = subjectOf(line);
    const rule = findMatchingRule(rulesOfKind, subject);
    return el("li", {}, rule ? matchLine(line, rule) : `${line} → ${explainNoMatch(subject, field, rulesOfKind)}`);
  }));
}

function refreshTry() {
  showLines(tryTitle, tryTitleResult, "title", (line) => ({ title: line }));
  showLines(tryDomain, tryDomainResult, "domain", subjectFromAddress);
  renderPreview();
}

let openTabs = null;

async function loadOpenTabs() {
  try {
    const [tabs, groups] = await Promise.all([browser.tabs.query({}), browser.tabGroups.query({})]);
    openTabs = { tabs, groups };
    openGroupList = groups;
    refreshGroupSuggestions();
    renderPreview();
  } catch (e) {
    say(`Could not read open tabs: ${e.message}`);
  }
}

function groupLabel(title) {
  if (title === undefined) {
    return "another group";
  }
  return title === "" ? "an unnamed group" : `"${title}"`;
}

function outcomeText(entry) {
  const target = `"${entry.targetGroup}"`;
  const leaving = entry.currentGroup === undefined ? "" : `, out of ${groupLabel(entry.currentGroup)}`;
  switch (entry.status) {
    case "will-move":
      return `➡️ Will move to ${target}${leaving}`;
    case "will-create":
      return `➡️ Will move to a new ${target} group${leaving}`;
    case "already-there":
      return `✅ Already in ${target}`;
    case "stays":
      return `⚠️ Stays in ${groupLabel(entry.currentGroup)}: matches ${target}, but moves only if `
        + `"Also move tabs that are already in a group" is ticked (a newly opened tab would go to ${target})`;
    case "pinned":
      return "📌 Pinned: never moved";
    default:
      return "❌ No rule matches";
  }
}

function renderPreview() {
  if (!openTabs) {
    return;
  }
  const { entries, all, unmatched } = previewTabs({
    tabs: openTabs.tabs, rules, groups: openTabs.groups, moveGroupedTabs: moveGrouped.checked
  });
  previewSummary.textContent =
    `${entries.length} of ${openTabs.tabs.length} open tabs match a rule; ${unmatched} don't.`;
  previewTable.hidden = false;
  previewBody.replaceChildren(...(showUnmatched.checked ? all : entries).map((entry) => {
    const title = entry.tab.title || entry.tab.url || "";
    const domain = hostOf(entry.tab.url ?? "") || entry.tab.url || "";
    return el("tr", {},
      el("td", { textContent: title, title }),
      el("td", { textContent: domain, title: domain }),
      el("td", { textContent: outcomeText(entry) }));
  }));
}

function renderExamples() {
  const list = (values) => el("ul", {}, ...values.map((v) => el("li", {}, el("code", { textContent: v }))));
  document.querySelector("#exampleTable tbody").replaceChildren(...EXAMPLES.map((example) => el("tr", {},
    el("td", {},
      `${FIELD_LABELS[example.field]} ${TYPE_LABELS[example.type]} `,
      el("code", { textContent: example.pattern }),
      example.note ? el("p", { className: "note", textContent: example.note }) : ""),
    el("td", {}, list(example.matches)),
    el("td", {}, list(example.doesNotMatch)))));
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
    renderPreview();
  } catch (e) {
    say(`Could not save: ${e.message}`);
  }
});

tryTitle.addEventListener("input", refreshTry);
tryDomain.addEventListener("input", refreshTry);
previewButton.addEventListener("click", loadOpenTabs);
showUnmatched.addEventListener("change", renderPreview);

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

setUpTabDialog({
  onAdd: (rule) => {
    rules.push(rule);
    render();
    persist().then(() => {
      refreshGroupSuggestions();
      refreshTry();
    });
  },
  onError: say
});

const settings = await loadSettings();
rules = settings.rules;
moveGrouped.checked = settings.moveGroupedTabs;
render();
renderExamples();
try {
  openGroupList = await browser.tabGroups.query({});
  refreshGroupSuggestions();
} catch (e) {
  say(`Could not read open tab groups for suggestions: ${e.message}`);
}

darkMode.checked = document.documentElement.dataset.theme === "dark";
darkMode.addEventListener("change", () => {
  const theme = darkMode.checked ? "dark" : "light";
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("theme", theme);
  } catch (e) {
    say(`Could not remember the theme: ${e.message}`);
  }
});
