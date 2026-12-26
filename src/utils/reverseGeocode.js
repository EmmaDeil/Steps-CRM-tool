export async function reverseGeocode(path, location, fetcher = fetch) {
  if (typeof path !== "string" ||
      !/^\/(?:[A-Za-z0-9._~-]+\/)*[A-Za-z0-9._~-]+\/?$/.test(path) ||
      path.split("/").some(part => part === "." || part === "..")) {
    throw new Error("Configure a valid same-origin reverse-geocoder path in Admin settings.");
  }
  if (!Number.isFinite(location.latitude) || Math.abs(location.latitude) > 90 ||
      !Number.isFinite(location.longitude) || Math.abs(location.longitude) > 180) {
    throw new Error("Recorded coordinates are invalid.");
  }
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: String(location.latitude),
    lon: String(location.longitude),
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetcher(`${path}?${params}`, {
      credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Location lookup failed (${response.status}).`);
    const result = await response.json();
    if (typeof result.display_name !== "string" || !result.display_name.trim()) {
      throw new Error("The location service did not return an address.");
    }
    return result.display_name.trim();
  } finally {
    clearTimeout(timeout);
  }
}
