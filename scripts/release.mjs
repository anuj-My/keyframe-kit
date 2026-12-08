// Builds dist/ and zips its contents as release/Keyframe-Kit-v<version>.zip, ready to attach
// to a GitHub release. Run `npm run check` first (the release workflow does).
//   node scripts/release.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { RELEASE_OPTIONS, zipDirectory } from "./zip.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

execFileSync(process.execPath, [join(root, "scripts", "build.mjs")], { cwd: root, stdio: "inherit" });

const zip = zipDirectory(join(root, "dist"), RELEASE_OPTIONS);
const out = join(root, "release", `Keyframe-Kit-v${version}.zip`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, zip);
console.log(`✔ ${(zip.length / 1024).toFixed(0)} KB → release/Keyframe-Kit-v${version}.zip`);
