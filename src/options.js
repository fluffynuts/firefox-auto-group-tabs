import { RULE_TYPES, compileRule, findMatchingRule, findRuleMatchingIgnoringCase } from "./matcher.js";
import { loadSettings, saveRules, saveMoveGroupedTabs, newRuleId } from "./settings.js";

const TYPE_LABELS = {
  startsWith: "starts with",
  contains: "contains",
  endsWith: "ends with",
  regex: "matches regex"
};

const tbody = document.querySelector("#rules tbody");
const emptyNote = document.getElementById("empty");
const message = document.getElementById("message");
const moveGrouped = document.getElementById("moveGrouped");
const tryTitle = document.getElementById("tryTitle");
const tryResult = document.getElementById("tryResult");

let rules = [];

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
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

function refreshValidity(row, rule) {
  const compiled = compileRule(rule);
  row.classList.toggle("invalid", !compiled.ok);
  row.classList.toggle("disabled", !rule.enabled);
  const errorSlot = row.querySelector(".error");
  errorSlot.textContent = compiled.ok ? "" : compiled.error;
}

function renderRow(rule, index) {
  const edit = (field, read) => (event) => {
    rule[field] = read(event.target);
    refreshValidity(row, rule);
    persist().then(refreshTry);
  };

  const typeSelect = el("select", {}, ...RULE_TYPES.map((t) => el("option", { value: t, textContent: TYPE_LABELS[t] })));
  typeSelect.value = rule.type;
  typeSelect.addEventListener("change", edit("type", (n) => n.value));

  const pattern = el("input", { type: "text", value: rule.pattern, ariaLabel: "Pattern" });
  pattern.addEventListener("change", edit("pattern", (n) => n.value));

  const group = el("input", { type: "text", value: rule.group, ariaLabel: "Group name" });
  group.addEventListener("change", edit("group", (n) => n.value.trim()));

  const enabled = el("input", { type: "checkbox", checked: rule.enabled, title: "Enabled" });
  enabled.addEventListener("change", edit("enabled", (n) => n.checked));

  const caseBox = el("input", {
    type: "checkbox",
    checked: !rule.caseSensitive,
    title: "Tick to ignore upper/lower case when matching"
  });
  caseBox.addEventListener("change", edit("caseSensitive", (n) => !n.checked));

  const up = el("button", { textContent: "↑", title: "Move up", disabled: index === 0 });
  up.addEventListener("click", () => move(index, -1));
  const down = el("button", { textContent: "↓", title: "Move down", disabled: index === rules.length - 1 });
  down.addEventListener("click", () => move(index, 1));
  const del = el("button", { textContent: "Delete", title: "Delete rule" });
  del.addEventListener("click", () => {
    rules.splice(index, 1);
    render();
    persist().then(refreshTry);
  });

  const row = el("tr", {},
    el("td", {}, enabled),
    el("td", {}, typeSelect),
    el("td", {}, pattern, el("p", { className: "error" })),
    el("td", {}, caseBox),
    el("td", {}, group),
    el("td", { className: "row-actions" }, up, down, del));
  refreshValidity(row, rule);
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
}

function caseHint(title) {
  const nearMiss = findRuleMatchingIgnoringCase(rules, title);
  return nearMiss
    ? `No rule matches, but ${TYPE_LABELS[nearMiss.type]} "${nearMiss.pattern}" would if "Case-insensitive" were ticked.`
    : "No rule matches this title.";
}

function refreshTry() {
  if (!tryTitle.value) {
    tryResult.textContent = "";
    return;
  }
  const rule = findMatchingRule(rules, tryTitle.value);
  tryResult.textContent = rule
    ? `Matches: ${TYPE_LABELS[rule.type]} "${rule.pattern}" → group "${rule.group}"`
    : caseHint(tryTitle.value);
}

function sanitiseImported(raw) {
  const list = Array.isArray(raw) ? raw : raw?.rules;
  if (!Array.isArray(list)) {
    throw new Error("expected a list of rules");
  }
  const valid = list.filter((r) =>
    r && RULE_TYPES.includes(r.type) && typeof r.pattern === "string" && typeof r.group === "string");
  const imported = valid.map((r) => ({
    id: newRuleId(),
    type: r.type,
    pattern: r.pattern,
    group: r.group.trim(),
    caseSensitive: r.caseSensitive === true,
    enabled: r.enabled !== false
  }));
  return { imported, skipped: list.length - valid.length };
}

document.getElementById("add").addEventListener("click", () => {
  rules.push({ id: newRuleId(), type: "startsWith", pattern: "", group: "", caseSensitive: false, enabled: true });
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

document.getElementById("export").addEventListener("click", () => {
  const json = JSON.stringify({ rules: rules.map(({ id, ...rest }) => rest) }, null, 2);
  const link = el("a", {
    href: URL.createObjectURL(new Blob([json], { type: "application/json" })),
    download: "tab-title-grouper-rules.json"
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
    const { imported, skipped } = sanitiseImported(JSON.parse(await file.text()));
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
