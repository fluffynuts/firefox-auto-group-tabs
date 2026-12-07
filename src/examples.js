// Worked examples shown on the options page. test/examples.test.js checks every
// claim here against the real matcher, so the documentation cannot drift.
export const EXAMPLES = [
  {
    field: "domain", type: "domain", pattern: "example.com",
    matches: ["example.com"],
    doesNotMatch: ["app.example.com", "notexample.com"]
  },
  {
    field: "domain", type: "domain", pattern: "*.example.com",
    matches: ["example.com", "app.example.com", "a.b.example.com"],
    doesNotMatch: ["notexample.com", "example.com.evil.org"]
  },
  {
    field: "domain", type: "domain", pattern: "localhost:7263",
    matches: ["localhost:7263"],
    doesNotMatch: ["localhost:8080", "localhost"],
    note: "With a port, only that exact host and port match. Without one (a plain localhost rule), every port matches."
  },
  {
    field: "domain", type: "regex", pattern: "^mastodon\\.",
    matches: ["mastodon.social", "mastodon.world", "mastodon.social.evil.org"],
    doesNotMatch: ["notmastodon.social"],
    note: "Looser than it looks: it also matches mastodon.social.evil.org. See the next example."
  },
  {
    field: "domain", type: "regex", pattern: "^mastodon\\.[a-z]+$",
    matches: ["mastodon.social", "mastodon.world"],
    doesNotMatch: ["mastodon.social.evil.org", "notmastodon.social"],
    note: "Anchoring both ends keeps it to one word after the dot."
  },
  {
    field: "title", type: "startsWith", pattern: "vibe",
    matches: ["vibe · my session", "Vibe · my session"],
    doesNotMatch: ["my vibe"]
  },
  {
    field: "title", type: "endsWith", pattern: "/ X",
    matches: ["Home / X", "Notifications / X"],
    doesNotMatch: ["X / Home"]
  }
];
