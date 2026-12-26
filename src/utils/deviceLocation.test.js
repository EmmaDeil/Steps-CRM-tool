import { test } from "node:test";
import { strict as assert } from "node:assert";
import { getDeviceLocation } from "./deviceLocation.js";

test("location access returns coordinates when granted and remains optional when denied", async (t) => {
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  t.after(() => {
    if (originalNavigator) Object.defineProperty(globalThis, "navigator", originalNavigator);
    else delete globalThis.navigator;
  });

  let requests = 0;
  const geolocation = {
    getCurrentPosition(success) {
      requests += 1;
      success({ coords: { latitude: 1, longitude: 2, accuracy: 3 } });
    },
  };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { geolocation } });

  assert.deepEqual(await getDeviceLocation(), {
    status: "available", latitude: 1, longitude: 2, accuracy: 3,
  });
  geolocation.getCurrentPosition = (_success, error) => {
    requests += 1;
    error({ code: 1 });
  };
  assert.deepEqual(await getDeviceLocation(), { status: "unavailable" });
  assert.equal(requests, 2);
});
