import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const sw = read("sw.js");
const push = read("push.js");
const native = read("scripts/native-notifications.js");
const capacitor = JSON.parse(read("capacitor.config.json"));
const pkg = JSON.parse(read("package.json"));
const manifest = JSON.parse(read("manifest.webmanifest"));

const inlineScripts = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/g)].map((match) => match[1]).filter(Boolean);
assert.ok(inlineScripts.length > 0, "The main page must retain its application script.");
for (const script of inlineScripts) new Function(script);

assert.ok(html.includes('<script src="./native-notifications.js"></script>'), "The native notification bridge must load before push.js.");
assert.ok(html.includes('<script src="./push.js"></script>'), "The push module must be loaded by the app.");
assert.ok(html.includes('<script src="./gamification.js"></script>'), "The gamification module must remain loaded.");
assert.ok(sw.includes('self.addEventListener("push"'), "The Service Worker must receive background push events.");
assert.ok(sw.includes("self.registration.showNotification"), "Push events must display OS notifications.");
assert.ok(push.includes("registration.pushManager.subscribe"), "The web app must retain browser push subscriptions.");
assert.ok(push.includes("nativeNotifications.requestPermission()"), "The Android app must request native notification permission.");
assert.ok(push.includes("nativeNotifications.scheduleReminder("), "The Android app must schedule local reminders.");
assert.ok(push.includes('api("upsert"'), "Reminders must be stored server-side.");
assert.ok(push.includes('api("test"'), "A web push test action must remain available.");
assert.ok(native.includes("LocalNotifications.requestPermissions"), "The Android adapter must request the OS permission.");
assert.ok(native.includes("LocalNotifications.schedule"), "The Android adapter must schedule OS notifications.");
assert.equal(capacitor.appId, "com.seakergg.selfhelp", "The Android package ID must be stable.");
assert.equal(capacitor.webDir, "www", "Capacitor must use the generated web directory.");
assert.ok(pkg.dependencies["@capacitor/local-notifications"], "The local notifications plugin must be installed.");
assert.equal(manifest.display, "standalone", "The PWA must remain installable.");
assert.ok(manifest.start_url, "The PWA must have a start URL.");

console.log("SelfHelp validation passed: PWA, browser push, Capacitor Android config and native notification permission/scheduling.");
