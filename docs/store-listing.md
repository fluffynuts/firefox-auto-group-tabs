# AMO listing text

**Name:** Tab Title Grouper

**Summary (max 250 chars):**
Automatically puts tabs into named tab groups based on their title: starts with, contains, ends with, or a regular expression.

**Description:**
Tab Title Grouper moves tabs into tab groups for you, according to rules you set.

Each rule says "when the tab's title starts with / contains / ends with / matches regex X, put it in the group called Y". If the group doesn't exist in that window, it is created.

- Four match types, including regular expressions for power users
- Case-insensitive by default, with a per-rule switch
- Rules are checked top to bottom; the first match wins
- Try-a-title box shows which rule would catch a title
- Tabs already in a group are left alone, unless you choose otherwise
- Pinned tabs are never touched
- Export and import your rules as a file
- Rules sync between devices through Firefox Sync, if you use it

Open the settings from the toolbar button.

Privacy: everything happens locally. Nothing is collected or sent anywhere.

Requires Firefox 139 or later.

**Category:** Tabs

**Permission justifications (for reviewers):**
- tabs: read each tab's title to match it against the user's rules
- tabGroups: find, create and add tabs to tab groups
- storage: save the user's rules
