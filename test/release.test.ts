// Checks the built release (dist/) and runs the installers against a throwaway folder.
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RELEASE_OPTIONS, crc32, zipDirectory } from "../scripts/zip.mjs";

const root = join(__dirname, "..");
const dist = join(root, "dist");
const isWin = process.platform === "win32";
let tmp: string;

beforeAll(() => {
  execFileSync(process.execPath, [join(root, "scripts", "build.mjs")], { cwd: root, stdio: "pipe" });
  tmp = mkdtempSync(join(tmpdir(), "kfk-release-"));
}, 60_000);
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const read = (...p: string[]) => readFileSync(join(dist, ...p), "utf8");

describe("dist layout", () => {
  it("has both panels, the installers and SETUP.txt", () => {
    for (const f of [
      "SETUP.txt",
      "Install-Windows.bat",
      "Install-Mac.command",
      "Uninstall-Windows.bat",
      "Uninstall-Mac.command",
      "ae-cep/CSXS/manifest.xml",
      "ae-cep/index.html",
      "ae-cep/main.js",
      "ae-cep/styles.css",
      "ae-cep/jsx/host.jsx",
      "premiere-uxp/manifest.json",
      "premiere-uxp/index.html",
      "premiere-uxp/main.js",
      "premiere-uxp/styles.css",
    ]) {
      expect(existsSync(join(dist, f)), f).toBe(true);
    }
  });

  it("does not ship tests or sources", () => {
    expect(existsSync(join(dist, "ae-cep", "test"))).toBe(false);
    expect(existsSync(join(dist, "ae-cep", "src"))).toBe(false);
  });

  it("versions match package.json everywhere", () => {
    const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
    const xml = read("ae-cep", "CSXS", "manifest.xml");
    expect(xml).toContain(`ExtensionBundleVersion="${version}"`);
    expect(xml).toContain(`<Extension Id="com.keyframekit.ae.panel" Version="${version}" />`);
    expect(JSON.parse(read("premiere-uxp", "manifest.json")).version).toBe(version);
    const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
    expect([lock.version, lock.packages[""].version]).toEqual([version, version]);
    expect(readFileSync(join(root, "CHANGELOG.md"), "utf8")).toContain(`## [${version}]`);
  });

  it("SETUP.txt shows the version and covers the steps people get stuck on", () => {
    const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
    const setup = read("SETUP.txt");
    expect(setup).toContain(`KEYFRAME KIT v${version}`);
    expect(setup).not.toContain("{{");
    expect(setup).toContain("Extract All"); // unzip on Windows
    expect(setup).toContain("CAN'T FIND IT IN THE MENU?");
    expect(setup).toContain("Extensions (Legacy)");
    expect(setup).toContain("com.keyframekit.ae"); // where to look
    expect(setup).toContain("Uninstall-Mac.command");
    expect(setup).toContain("Developer Mode");
    // Plain ASCII and short lines: readable in Notepad and TextEdit without wrapping.
    expect(setup).toMatch(/^[\x09\x0a\x0d\x20-\x7e]*$/);
    expect(Math.max(...setup.split(/\r?\n/).map((l) => l.length))).toBeLessThanOrEqual(90);
  });

  it("installers allow unsigned panels up to CSXS 16 on both platforms", () => {
    expect(read("Install-Windows.bat")).toContain("for %%v in (9 10 11 12 13 14 15 16) do reg add HKCU\\Software\\Adobe\\CSXS.%%v");
    expect(read("Install-Mac.command")).toContain("for v in 9 10 11 12 13 14 15 16; do");
  });

  it("AE manifest points at files that exist and the debug file uses the same panel id", () => {
    const xml = read("ae-cep", "CSXS", "manifest.xml");
    expect(xml).toMatch(/<MainPath>\.\/index\.html<\/MainPath>/);
    expect(xml).toMatch(/<ScriptPath>\.\/jsx\/host\.jsx<\/ScriptPath>/);
    expect(read("ae-cep", ".debug")).toContain('Extension Id="com.keyframekit.ae.panel"');
    expect(xml).not.toMatch(/cachekit/i);
  });

  it("host.jsx in dist is the joined source with every tool function", () => {
    const jsx = read("ae-cep", "jsx", "host.jsx");
    for (const fn of ["kfk_grid", "kfk_animate", "kfk_ease", "kfk_anchor", "kfk_stagger", "kfk_align", "kfk_expression", "kfk_shake", "kfk_counter", "kfk_rename", "kfk_nullController", "kfk_precomposeEach", "kfk_reverseOrder", "kfk_workArea", "kfk_renderQueue", "kfk_addAdjustment", "kfk_addText", "kfk_count", "kfk_remove", "kfk_purge"]) {
      expect(jsx).toContain(`function ${fn}(`);
    }
  });

  it("panels load main.js and styles.css", () => {
    for (const app of ["ae-cep", "premiere-uxp"]) {
      const html = read(app, "index.html");
      expect(html).toContain('src="main.js"');
      expect(html).toContain('href="styles.css"');
    }
    expect(read("ae-cep", "index.html")).toContain("<title>Keyframe Kit</title>");
  });

  it("Windows scripts use CRLF line endings, Mac scripts LF", () => {
    for (const f of ["Install-Windows.bat", "Uninstall-Windows.bat"]) expect(read(f)).not.toMatch(/[^\r]\n/);
    for (const f of ["Install-Mac.command", "Uninstall-Mac.command"]) expect(read(f)).not.toContain("\r");
  });
});

/** A copy of dist/ in a temp folder, plus a fake user profile with an old CacheKit install. */
function stage(name: string) {
  const zip = join(tmp, name, "unzipped");
  const profile = join(tmp, name, "profile");
  cpSync(dist, zip, { recursive: true });
  mkdirSync(profile, { recursive: true });
  return { zip, profile };
}

describe.skipIf(!isWin)("Windows installer", () => {
  it("installs, replaces the old CacheKit panel, and uninstalls", () => {
    const { zip, profile } = stage("win");
    const ext = join(profile, "Adobe", "CEP", "extensions");
    mkdirSync(join(ext, "com.cachekit.ae"), { recursive: true });
    writeFileSync(join(ext, "com.cachekit.ae", "old.txt"), "old");
    const env = { ...process.env, APPDATA: profile, KFK_TEST: "1" };

    const install = spawnSync("cmd.exe", ["/c", join(zip, "Install-Windows.bat")], { env, encoding: "utf8" });
    expect(install.status, install.stdout + install.stderr).toBe(0);
    expect(install.stdout).toContain("Done!");
    expect(existsSync(join(ext, "com.keyframekit.ae", "CSXS", "manifest.xml"))).toBe(true);
    expect(existsSync(join(ext, "com.keyframekit.ae", "jsx", "host.jsx"))).toBe(true);
    expect(existsSync(join(ext, "com.cachekit.ae"))).toBe(false);

    // Running it again (an update) works too.
    expect(spawnSync("cmd.exe", ["/c", join(zip, "Install-Windows.bat")], { env }).status).toBe(0);

    const un = spawnSync("cmd.exe", ["/c", join(zip, "Uninstall-Windows.bat")], { env, encoding: "utf8" });
    expect(un.status).toBe(0);
    expect(existsSync(join(ext, "com.keyframekit.ae"))).toBe(false);
  });

  it("explains what to do when run outside the unzipped folder", () => {
    const { profile } = stage("win-alone");
    const lonely = join(tmp, "win-alone", "only-bat");
    mkdirSync(lonely);
    cpSync(join(dist, "Install-Windows.bat"), join(lonely, "Install-Windows.bat"));
    const r = spawnSync("cmd.exe", ["/c", join(lonely, "Install-Windows.bat")], { env: { ...process.env, APPDATA: profile, KFK_TEST: "1" }, encoding: "utf8" });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("Unzip everything first");
  });
});

const bash = spawnSync("bash", ["--version"]).status === 0;
describe.skipIf(!bash)("Mac installer (run with bash)", () => {
  it("installs into ~/Library/…/CEP/extensions, replaces CacheKit, and uninstalls", () => {
    const { zip, profile } = stage("mac");
    const ext = join(profile, "Library", "Application Support", "Adobe", "CEP", "extensions");
    mkdirSync(join(ext, "com.cachekit.ae"), { recursive: true });
    const env = { ...process.env, HOME: profile, KFK_TEST: "1" };

    const r = spawnSync("bash", [join(zip, "Install-Mac.command").replace(/\\/g, "/")], { env, encoding: "utf8" });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toContain("Done!");
    expect(existsSync(join(ext, "com.keyframekit.ae", "CSXS", "manifest.xml"))).toBe(true);
    expect(existsSync(join(ext, "com.cachekit.ae"))).toBe(false);

    const un = spawnSync("bash", [join(zip, "Uninstall-Mac.command").replace(/\\/g, "/")], { env, encoding: "utf8" });
    expect(un.status).toBe(0);
    expect(existsSync(join(ext, "com.keyframekit.ae"))).toBe(false);
  });

  it("both Mac scripts pass bash -n", () => {
    for (const f of ["Install-Mac.command", "Uninstall-Mac.command"]) {
      expect(spawnSync("bash", ["-n", join(dist, f).replace(/\\/g, "/")]).status, f).toBe(0);
    }
  });
});

/** Python's zipfile is an independent ZIP reader (preinstalled on CI runners). */
const python = ["python3", "python"].find((p) => spawnSync(p, ["-c", "import zipfile"]).status === 0);

describe("release zip", () => {
  it("crc32 matches the standard check value", () => {
    expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
  });

  it("is reproducible", () => {
    expect(zipDirectory(dist, RELEASE_OPTIONS).equals(zipDirectory(dist, RELEASE_OPTIONS))).toBe(true);
  });

  it.skipIf(!python)("is a valid zip with the files at the root and executable Mac scripts", () => {
    const file = join(tmp, "release.zip");
    writeFileSync(file, zipDirectory(dist, RELEASE_OPTIONS));
    const script = [
      "import json, sys, zipfile",
      "z = zipfile.ZipFile(sys.argv[1])",
      "bad = z.testzip()",
      "info = {i.filename: [i.external_attr >> 16, len(z.read(i))] for i in z.infolist()}",
      "print(json.dumps({'bad': bad, 'info': info}))",
    ].join("\n");
    const r = spawnSync(python!, ["-c", script, file], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    const { bad, info } = JSON.parse(r.stdout) as { bad: string | null; info: Record<string, [number, number]> };
    expect(bad).toBeNull();
    expect(Object.keys(info)).toContain("SETUP.txt");
    expect(Object.keys(info)).toContain("ae-cep/CSXS/manifest.xml");
    expect(Object.keys(info).some((n) => n.startsWith("dist/"))).toBe(false);
    expect(Object.keys(info)).not.toContain("ae-cep/.debug");
    expect(info["Install-Mac.command"][0]).toBe(0o100755);
    expect(info["Install-Windows.bat"][0]).toBe(0o100644);
    expect(info["ae-cep/jsx/host.jsx"][1]).toBe(readFileSync(join(dist, "ae-cep", "jsx", "host.jsx")).length);
  });
});
