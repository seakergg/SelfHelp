import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const sw = read("sw.js");
const push = read("push.js");
const manifest = JSON.parse(read("manifest.webmanifest"));

const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]).filter(Boolean);
assert.ok(inlineScripts.length > 0, "The main page must retain its application script.");
for (const script of inlineScripts) new Function(script);

assert.ok(html.includes('<script src="./push.js"></script>'), "The push module must be loaded by the app.");
assert.ok(html.includes('<script src="./gamification.js"></script>'), "The gamification module must remain loaded.");
assert.ok(sw.includes('self.addEventListener("push"'), "The Service Worker must receive background push events.");
assert.ok(sw.includes("self.registration.showNotification"), "Push events must display OS notifications.");
assert.ok(push.includes("registration.pushManager.subscribe"), "The app must create a browser push subscription.");
assert.ok(push.includes('api("subscribe"'), "The subscription must be saved on the server.");
assert.ok(push.includes('api("upsert"'), "Reminders must be stored server-side.");
assert.ok(push.includes('api("test"'), "A real push test action must be available.");
assert.equal(manifest.display, "standalone", "The PWA must remain installable.");
assert.ok(manifest.start_url, "The PWA must have a start URL.");

console.log("SelfHelp validation passed: inline app, PWA manifest, Service Worker push, device subscription and reminder API.");
