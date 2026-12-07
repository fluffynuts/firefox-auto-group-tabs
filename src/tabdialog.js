import { RULE_FIELDS, TYPES_BY_FIELD, cleanDomainPattern, compileRule } from "./matcher.js";
import { FIELD_LABELS, TYPE_LABELS } from "./labels.js";
import { defaultTypeFor, filterTabs, listedHost, listedTitle, selectableTabs, suggestedPattern } from "./tabchoice.js";
import { newRuleId } from "./settings.js";

const byId = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/**
 * Wires the "Select tab…" dialog: pick an open tab, adjust the suggested rule, add it.
 * `onAdd` receives the finished rule; `onError` is told when open tabs can't be read.
 */
export function setUpTabDialog({ onAdd, onError }) {
  const dialog = byId("tabDialog");
  const table = byId("tabDialogTable");
  const form = byId("tabDialogForm");
  const field = byId("dlgField");
  const type = byId("dlgType");
  const pattern = byId("dlgPattern");
  const caseBox = byId("dlgCase");
  const group = byId("dlgGroup");
  const addButton = byId("dlgAdd");

  let chosen = null;
  // Once the person edits the pattern, switching condition must not overwrite it.
  let patternEdited = false;

  field.replaceChildren(...RULE_FIELDS.map((f) => el("option", { value: f, textContent: FIELD_LABELS[f] })));

  const fillTypes = () => {
    type.replaceChildren(...TYPES_BY_FIELD[field.value].map((t) => el("option", { value: t, textContent: TYPE_LABELS[t] })));
  };

  const currentRule = () => ({
    id: newRuleId(),
    field: field.value,
    type: type.value,
    pattern: pattern.value,
    group: group.value.trim(),
    caseSensitive: !caseBox.checked,
    enabled: true
  });

  const validate = () => {
    const isDomain = field.value === "domain";
    caseBox.checked = isDomain || caseBox.checked;
    caseBox.disabled = isDomain;
    caseBox.title = isDomain ? "Domain names are never case-sensitive" : "";
    const compiled = compileRule(currentRule());
    const problem = (which) => compiled.problems?.[which] ?? "";
    byId("dlgPatternError").textContent = problem("pattern");
    byId("dlgGroupError").textContent = problem("group");
    pattern.ariaInvalid = problem("pattern") ? "true" : "false";
    group.ariaInvalid = problem("group") && group.value !== "" ? "true" : "false";
    addButton.disabled = !chosen || !compiled.ok;
  };

  const suggest = () => {
    if (!patternEdited) {
      pattern.value = suggestedPattern(chosen, field.value, type.value);
    }
    validate();
  };

  const choose = (tab) => {
    chosen = tab;
    patternEdited = false;
    field.value = "title";
    fillTypes();
    type.value = defaultTypeFor("title");
    caseBox.checked = true;
    form.hidden = false;
    suggest();
  };

  field.addEventListener("change", () => {
    fillTypes();
    type.value = defaultTypeFor(field.value);
    patternEdited = false;
    suggest();
  });
  type.addEventListener("change", suggest);
  pattern.addEventListener("input", () => {
    patternEdited = true;
    validate();
  });
  pattern.addEventListener("change", () => {
    if (field.value === "domain" && type.value === "domain") {
      pattern.value = cleanDomainPattern(pattern.value);
      validate();
    }
  });
  caseBox.addEventListener("change", validate);
  group.addEventListener("input", validate);

  addButton.addEventListener("click", () => {
    onAdd(currentRule());
    dialog.close();
  });
  byId("dlgCancel").addEventListener("click", () => dialog.close());

  // Any way of closing (Cancel, Add, Escape) fires "close"; the page is scrollable again then.
  dialog.addEventListener("close", () => document.documentElement.classList.remove("dialog-open"));

  const filterBox = byId("tabFilter");
  let openTabs = [];
  let visibleTabs = [];

  const renderList = () => {
    visibleTabs = filterTabs(openTabs, filterBox.value);
    byId("tabDialogEmpty").hidden = openTabs.length > 0;
    byId("tabFilterEmpty").hidden = openTabs.length === 0 || visibleTabs.length > 0;
    filterBox.hidden = openTabs.length === 0;
    table.hidden = visibleTabs.length === 0;
    table.tBodies[0].replaceChildren(...visibleTabs.map((tab) => {
      const title = listedTitle(tab);
      const host = listedHost(tab);
      const radio = el("input", { type: "radio", name: "dlgTab", checked: tab === chosen, ariaLabel: `Select ${title}` });
      // A radio click also bubbles to the row, and re-clicking the chosen row must not discard edits.
      const select = () => {
        radio.checked = true;
        if (tab !== chosen) {
          choose(tab);
        }
      };
      radio.addEventListener("change", select);
      const row = el("tr", {},
        el("td", {}, radio),
        el("td", { textContent: host, title: host }),
        el("td", { textContent: title, title }));
      row.addEventListener("click", select);
      return row;
    }));
  };

  // One match left is almost certainly the one wanted; picking it saves a click,
  // but never replaces what the person has already chosen and may have edited.
  filterBox.addEventListener("input", () => {
    renderList();
    if (visibleTabs.length === 1 && visibleTabs[0] !== chosen) {
      choose(visibleTabs[0]);
      renderList();
    }
  });
  filterBox.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && filterBox.value !== "") {
      // Only the first Escape clears; with nothing to clear, Escape closes the dialog as usual.
      event.preventDefault();
      filterBox.value = "";
      renderList();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (visibleTabs.length === 1) {
        choose(visibleTabs[0]);
        renderList();
        group.focus();
      }
    }
  });

  byId("selectTab").addEventListener("click", async () => {
    try {
      openTabs = selectableTabs(await browser.tabs.query({}));
    } catch (e) {
      onError(`Could not read open tabs: ${e.message}`);
      return;
    }
    chosen = null;
    form.hidden = true;
    addButton.disabled = true;
    group.value = "";
    filterBox.value = "";
    renderList();
    document.documentElement.classList.add("dialog-open");
    dialog.showModal();
    filterBox.focus();
  });
}
