# Auto Tab Grouper

A Firefox extension that automatically moves tabs into named tab groups, based on rules about the tab's title or its domain.

For example: any tab whose title starts with `vibe` goes into the group called `vibe`; every page on `*.example.com` goes into the group called `work`.

<details open>
<summary><strong>Light mode</strong></summary>

![The rules table on the settings page, in light mode](docs/screenshots/light-1-rules.png)

![The "Try it out" boxes showing which rule catches each title and domain, in light mode](docs/screenshots/light-2-try-it-out.png)

</details>

<details>
<summary><strong>Dark mode</strong></summary>

![The rules table on the settings page, in dark mode](docs/screenshots/dark-1-rules.png)

![The "Try it out" boxes showing which rule catches each title and domain, in dark mode](docs/screenshots/dark-2-try-it-out.png)

</details>

## Rules

Open the settings by clicking the extension's toolbar button. Each rule has:

| Field | Meaning |
|---|---|
| On | Rule is active |
| Match on | `Tab title`, `Domain` or `URL` |
| Condition | For titles: `starts with`, `contains`, `ends with`, or `matches regex`. For domains: `is`, or `matches regex` |
| Pattern | The text (or regular expression) to look for |
| Case-insensitive | Titles only. Ticked (the default): upper/lower case is ignored. Domain names are never case-sensitive |
| Move to group | The tab group's name. Suggestions are offered as you type: every group name already used in a rule, plus the tab groups currently open in any window (so a name like `yumbi prod` is picked, not retyped) |

**Domains.** `example.com` matches exactly that domain. `*.example.com` matches `example.com` and all its subdomains, at any depth; it never matches look-alikes such as `notexample.com`. A `*` anywhere else is not accepted: use `matches regex` for anything more exotic. Add a port, such as `localhost:7263` or `*.example.com:8080`, to match only that exact host and port; without one, every port matches. A port rule compares against the port the tab is really on, so `example.com:443` matches `https://example.com/` but not `http://example.com/`. Pasting an address (such as `https://some.domain/path` copied from the URL bar) into a domain `is` rule keeps just `some.domain`: the scheme, credentials, path, query and fragment are dropped, and the result is lower-cased. IPv6 addresses (`[::1]`) are not supported. Only web pages (`http` and `https`) have a domain; other tabs never match a domain rule. `matches regex` always sees the host name alone, without the port.

Rules are checked from the top and the **first match wins**. A rule that an earlier rule already catches everything for can never take effect, so the settings page warns on it and names the rule above; move it up to fix that. If the rule above sends those tabs to the same group, the warning says the rule is *redundant* instead, since you may have meant a different group or mistyped the name. This is checked for domain rules (`*.example.com` above `app.example.com`, a duplicate, a port-less rule above one with a port, a regex above a plain host it matches) and URL rules (below a domain rule for the same site, or below a URL rule that is only a prefix of it, such as `^https://github.com/.*` above `^https://github\.com/.*/pull/.*`; an unescaped `.` above counts as matching any character, so it covers a literal dot below). The warning appears only when it can be sure: a URL rule needs a regex starting `^https://` or `^http://` with a fully literal host followed by `/`, `:` or `$`; regexes are compared only when identical or when the one above is a plain prefix (literal characters and `.`, optionally ending `.*`) of the one below. Title rules are not checked, and a missed warning is possible where a false one would not be. If the named group does not exist in the tab's window, it is created. Groups are matched by exact name, per window; tabs are never moved between windows. Pinned tabs are never moved.

Saving a rule re-checks all open tabs straight away.

### Building a rule from an open tab

**Select tab…** (next to **Add rule**) lists your open tabs, from every window, with their domain and title; Firefox's own `about:` pages and this extension's pages are left out. A filter box at the top narrows the list as you type (every word must appear in the domain or the title, ignoring case). If one tab is left it is selected for you, **Enter** in the filter box selects it and moves on to the group field, and **Escape** clears the filter (a second Escape closes the dialog). Pick a tab and a form offers the same choices as the table: match on title or domain, the condition, the pattern, case sensitivity and the group (with the same group suggestions). The pattern is filled in for you: the full tab title with `starts with`, or the host (with its port, if it isn't the default) for a domain rule, and it is refilled when you switch between title and domain. Once you edit the pattern yourself, changing the condition leaves it alone. **Add rule** appends the rule at the end of the list; **Cancel** adds nothing.

### Option: also move tabs that are already in a group

Off by default: a tab that is already in some group is left alone. When on, a matching tab is moved out of its current group into the rule's group. Note that this applies each time a tab's title changes, so a matching tab you move by hand will be moved back.

This also decides what happens to a link you ctrl-click (or open in a new tab) from a tab that is in a group: Firefox puts the new tab into its opener's group, so it counts as "already in a group". With this option off, a [URL rule](#url-rules-prototype) will not move it out of that group; tick the option if you want URL rules to win over the opener's group, and leave it off if you would rather such tabs stay with the list they came from.

### URL rules (prototype)

A `URL` rule has one condition, `matches regex`, tested against the whole address (scheme, host, path and query), for example `^https://github\.com/[^/]+/[^/]+/pull/\d+` to collect every GitHub pull request.

URL rules are different from title and domain rules in *when* they apply. They are checked only when a tab first shows a web page: a new tab, a ctrl- or shift-clicked link, a link opened from another app, a URL typed into a fresh tab. A ctrl-clicked link from a tab in a group starts out in that group, so it is only moved if [Also move tabs that are already in a group](#option-also-move-tabs-that-are-already-in-a-group) is ticked. Clicking a link inside a tab never regroups it, which would be surprising. A tab placed by a URL rule is afterwards left alone by every other rule, so a later title change cannot pull it into a broader group. Tabs that are already open when you save rules or start Firefox are not swept by URL rules, and neither the preview nor the try-it-out boxes include them.

Rules are still one ordered list where the first match wins; URL rules have no extra priority, so put one above a broader domain rule if it should win on a tab's first load. When Firefox restores tabs at startup they may count as first loads.

### Try it out

"Try some titles" and "Try some domains" take one entry per line (a host, `host:port` or a full address can be pasted into the domain box) and show, for each, which rule would catch it, and why a near-miss, such as a case difference, doesn't. Each box tests only the rules of its own kind; for a real tab all rules are checked in order.

### Preview against your open tabs

The "Preview open tabs" button shows a table (title, domain, what would happen) of the open tabs that match a rule, using the rules as they appear on the page, even if not yet saved. Tick "Also show tabs that don't match any rule" to see the rest. The last column says what would happen:

- ➡️ **Will move to "x"**: it isn't in a group (or is in another group and the option above is ticked). Tabs that aren't in a group move as soon as a rule is saved.
- ➡️ **Will move to a new "x" group**: the group doesn't exist in that tab's window yet.
- ✅ **Already in "x"**: nothing to do.
- ⚠️ **Stays in "y"**: it matches, but is in another group and won't move unless "Also move tabs that are already in a group" is ticked. A newly opened tab would go to "x".
- 📌 **Pinned**: never moved.
- ❌ **No rule matches**.

Tab titles are only shown when you press the button.

### Examples

The collapsible "Examples" section shows worked rules, including regular expressions that are looser than they look. Every example on the page is checked against the real matcher by the unit tests.

### Dark mode

The "Dark mode" switch at the top of the settings page changes the page's theme and remembers your choice. Until you choose, it follows your system's light or dark setting.

### Backup

Rules can be exported to, and imported from, a JSON file. This is also how to move your rules to another device. Importing adds to your existing rules.

## Privacy

The extension reads each tab's title and address locally in order to match them against your rules. It collects and transmits nothing. Your rules are stored locally in Firefox. To move them to another device, use Export and Import.

Permissions: `tabs` (read tab titles and addresses), `tabGroups` (find, create and fill groups), `storage` (save your rules).

Requires Firefox 142 or later (tab groups API).

## Development

```
make help       # list the targets
make test       # unit tests (node's built-in runner)
make lint       # web-ext lint
make dist       # test, lint, then package into dist/
```

The same `make dist` runs on every push and pull request via GitHub Actions, which keeps the built zip as a downloadable artifact.

To try it: `about:debugging` → This Firefox → Load Temporary Add-on → pick `src/manifest.json`.

To try port rules against real tabs, `scripts/serve-both.py [folder]` serves a folder over HTTP (port 80) and HTTPS (port 443, self-signed certificate) at once. Those ports need root; `--http-port` and `--https-port` choose others, though then neither scheme is on its default port. A rule `localhost:443` should group `https://localhost/` but not `http://localhost/`.

`matcher.js` and `decision.js` are pure and unit-tested; `background.js`, `settings.js` and the options page need Firefox and are checked by hand.

## License

BSD 2-Clause; see [LICENSE](LICENSE).
