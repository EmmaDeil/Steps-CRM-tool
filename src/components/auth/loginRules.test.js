import { test } from "node:test";
import { strict as assert } from "node:assert";
import { canSubmitLogin, isValidLoginEmail } from "./loginRules.js";

test("the password step requires a complete email format", () => {
  assert.equal(isValidLoginEmail("person@example"), false);
  assert.equal(isValidLoginEmail(" person@example.com "), true);
});

test("sign-in requires the loaded policy minimum, not an exact password length", () => {
  assert.equal(canSubmitLogin("person@example.com", "a".repeat(11), 12), false);
  assert.equal(canSubmitLogin("person@example.com", "a".repeat(12), 12), true);
  assert.equal(canSubmitLogin("person@example.com", "a".repeat(13), 12), true);
  assert.equal(canSubmitLogin("person@example.com", "a".repeat(8), 8), true);
  assert.equal(canSubmitLogin("person@example.com", "a".repeat(12), null), false);
  assert.equal(canSubmitLogin("invalid", "a".repeat(12), 12), false);
});
