import test from "node:test";
import assert from "node:assert/strict";
import { reverseGeocode } from "./reverseGeocode.js";

test("reverse lookup uses the configured local path and retains the returned address", async () => {
  const result = await reverseGeocode("/geocoder/reverse", { latitude: 6.5, longitude: 3.3 }, async (url, options) => {
    assert.equal(url, "/geocoder/reverse?format=jsonv2&lat=6.5&lon=3.3");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    return { ok: true, json: async () => ({ display_name: "Example address" }) };
  });
  assert.equal(result, "Example address");
});

test("reverse lookup rejects unsafe paths, invalid coordinates and empty results", async () => {
  for (const path of ["https://example.test/reverse", "//example.test/reverse", "/geocoder/../reverse", "/reverse?key=secret"]) {
    await assert.rejects(reverseGeocode(path, { latitude: 0, longitude: 0 }), /same-origin/);
  }
  await assert.rejects(reverseGeocode("/reverse", { latitude: 91, longitude: 0 }), /coordinates/);
  await assert.rejects(reverseGeocode("/reverse", { latitude: 0, longitude: 0 }, async () => ({ ok: true, json: async () => ({}) })), /did not return an address/);
});
