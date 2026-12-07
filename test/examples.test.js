import { test } from "node:test";
import assert from "node:assert/strict";
import { EXAMPLES } from "../src/examples.js";
import { compileRule } from "../src/matcher.js";

for (const example of EXAMPLES) {
  const label = `${example.field} ${example.type} ${example.pattern}`;
  const compiled = compileRule({ ...example, group: "g", caseSensitive: false, enabled: true });

  test(`example rule is valid: ${label}`, () => {
    assert.equal(compiled.ok, true, compiled.error);
  });

  test(`documented matches hold: ${label}`, () => {
    for (const value of example.matches) {
      assert.equal(compiled.test(value), true, `should match ${value}`);
    }
  });

  test(`documented non-matches hold: ${label}`, () => {
    for (const value of example.doesNotMatch) {
      assert.equal(compiled.test(value), false, `should not match ${value}`);
    }
  });
}

test("the examples include the regex that is looser than it looks", () => {
  const loose = EXAMPLES.find((e) => e.pattern === "^mastodon\\.");
  assert.ok(loose.matches.includes("mastodon.social.evil.org"));
  assert.ok(loose.note);
});
