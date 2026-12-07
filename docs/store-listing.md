# AMO listing text

**Name:** Auto Tab Grouper

**Summary (max 250 chars):**
Automatically puts tabs into named tab groups using your own rules on a tab's title, domain (with optional port) or address. Build rules from your open tabs; warnings show when one rule hides another.

**Description:**
Auto Tab Grouper moves tabs into tab groups for you, according to rules you set.

Each rule says "when the tab's title (or domain or address) starts with / contains / ends with / is / matches regex X, put it in the group called Y". If the group doesn't exist in that window, it is created.

- Match on the tab's title or its domain; `*.example.com` covers a domain and all its subdomains, and `localhost:7263` narrows a rule to one port; pasting a full address keeps just the domain
- Title rules: starts with, contains, ends with, or a regular expression for power users
- Case-insensitive by default, with a per-rule switch
- "Select tab…" builds a rule from one of your open tabs, with the title or domain filled in, and a filter box to find the tab quickly
- Group names are suggested as you type, from your other rules and your open tab groups
- Regex rules on the full address (for example every GitHub pull request) apply when a tab first opens a page, not when you navigate within it
- Rules are checked top to bottom; the first match wins, and a rule that an earlier rule makes unreachable is flagged with a warning
- Try-a-title and try-a-domain boxes show which rule would catch what you type
- Tabs already in a group are left alone, unless you choose otherwise
- Pinned tabs are never touched
- Export and import your rules as a file, to back them up or move them to another device

Open the settings from the toolbar button.

Privacy: everything happens locally. Nothing is collected or sent anywhere.

Requires Firefox 139 or later.

**Category:** Tabs

**Permission justifications (for reviewers):**
- tabs: read each tab's title and address to match them against the user's rules
- tabGroups: find, create and add tabs to tab groups
- storage: save the user's rules (locally)
