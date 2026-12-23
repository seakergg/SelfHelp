import { cp, mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";
const root = process.cwd();
const out = resolve(root, "www");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const file of ["index.html", "gamification.js", "push.js", "sw.js", "manifest.webmanifest", "native-notifications.js"]) {
  await cp(resolve(root, file), resolve(out, file));
}
await cp(resolve(root, "assets"), resolve(out, "assets"), { recursive: true });
console.log("Prepared SelfHelp web assets for the Android application.");
