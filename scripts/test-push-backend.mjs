import assert from "node:assert/strict";

const endpoint = process.env.SELFHELP_PUSH_API ||
  "https://byjgizbdkatasysihsgv.supabase.co/functions/v1/selfhelp-reminders";
const apiKey = "sb_publishable_5pwqYGZdwKcJYP2PsDrUKQ_D3nYRDcn";

async function call(action, payload = {}, device = null) {
  const headers = { "Content-Type": "application/json", apikey: apiKey };
  if (device) {
    headers.Authorization = "Bearer " + device.deviceToken;
    headers["x-selfhelp-device-id"] = device.deviceId;
  }
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({ action, ...payload })
  });
  const result = await response.json().catch(() => ({}));
  assert.equal(response.ok, true, action + " failed: " + (result.error || response.status));
  return result;
}

let device;
try {
  const registration = await call("register");
  assert.equal(registration.ok, true);
  assert.match(registration.deviceId, /^[0-9a-f-]{36}$/i);
  assert.ok(registration.deviceToken.length >= 40);
  device = registration;

  const config = await call("config", {}, device);
  assert.equal(config.configured, true, "VAPID keys must be available.");
  assert.ok(config.publicKey, "The VAPID public key must be returned.");

  const reminders = await call("list", {}, device);
  assert.ok(Array.isArray(reminders.reminders), "Reminder storage must be reachable.");

  console.log("Background push backend check passed: device registration, VAPID config and reminder API.");
} finally {
  if (device) {
    const cleanup = await call("delete-device", {}, device);
    assert.equal(cleanup.ok, true, "The temporary integration-test device must be deleted.");
  }
}
