# Tab Title Grouper

A Firefox extension that automatically moves tabs into named tab groups based on rules about the tab's title.

For example: any tab whose title starts with `vibe` goes into the group called `vibe`.

![Tab Title Grouper settings page](docs/settings-screenshot.png)

## Rules

Open the settings by clicking the extension's toolbar button. Each rule has:

| Field | Meaning |
|---|---|
| On | Rule is active |
| When the title… | `starts with`, `contains`, `ends with`, or `matches regex` |
| Pattern | The text (or regular expression) to look for |
| Case-insensitive | Ticked (the default): upper/lower case is ignored |
| Move to group | The tab group's name |

Rules are checked from the top and the **first match wins**. If the named group does not exist in the tab's window, it is created. Groups are matched by exact name, per window; tabs are never moved between windows. Pinned tabs are never moved.

Saving a rule re-checks all open tabs straight away.

### Option: also move tabs that are already in a group

Off by default: a tab that is already in some group is left alone. When on, a matching tab is moved out of its current group into the rule's group. Note that this applies each time a tab's title changes, so a matching tab you move by hand will be moved back.

### Try a title

Type a tab title into the "Try a title" box to see which rule would catch it, and why a near-miss (such as a case difference) doesn't.

### Backup

Rules can be exported to, and imported from, a JSON file. This is also how to move your rules to another device. Importing adds to your existing rules.

## Privacy

The extension reads tab titles locally in order to match them against your rules. It collects and transmits nothing. Your rules are stored locally in Firefox. To move them to another device, use Export and Import.

Permissions: `tabs` (read tab titles), `tabGroups` (find, create and fill groups), `storage` (save your rules).

Requires Firefox 139 or later (tab groups API).

## Development

```
make help       # list the targets
make test       # unit tests (node's built-in runner)
make lint       # web-ext lint
make dist       # test, lint, then package into dist/
```

The same `make dist` runs on every push and pull request via GitHub Actions, which keeps the built zip as a downloadable artifact.

To try it: `about:debugging` → This Firefox → Load Temporary Add-on → pick `src/manifest.json`.

`matcher.js` and `decision.js` are pure and unit-tested; `background.js`, `settings.js` and the options page need Firefox and are checked by hand.

## License

BSD 2-Clause; see [LICENSE](LICENSE).
