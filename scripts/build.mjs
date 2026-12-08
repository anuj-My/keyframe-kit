// Builds both plugins into dist/<app>/ (ready to load in the host app).
//   node scripts/build.mjs          one-off build
//   node scripts/build.mjs --watch  rebuild on change
import * as esbuild from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, watch as watchDir, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSX_DIR, joinJsx } from "./jsx.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const watch = process.argv.includes("--watch");

const apps = [
  // UXP resolves these at runtime via require(); don't bundle them.
  { name: "premiere-uxp", external: ["uxp", "premierepro", "fs", "os"] },
  // CEP uses window.cep_node.require at runtime, so nothing is external.
  { name: "ae-cep", external: [] },
];

for (const app of apps) {
  const out = join(root, "dist", app.name);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  // Static files: manifest and html, the shared stylesheet, and (AE) the joined host script.
  const copyStatic = () => {
    cpSync(join(root, "apps", app.name, "static"), out, { recursive: true });
    cpSync(join(root, "packages", "ui", "src", "styles.css"), join(out, "styles.css"));
    if (app.name === "ae-cep") {
      mkdirSync(join(out, "jsx"), { recursive: true });
      writeFileSync(join(out, "jsx", "host.jsx"), joinJsx());
    }
  };
  copyStatic();

  const options = {
    entryPoints: [join(root, "apps", app.name, "src", "main.ts")],
    outfile: join(out, "main.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2019",
    sourcemap: watch ? "inline" : false,
    external: app.external,
    tsconfig: join(root, "tsconfig.json"),
    logLevel: "info",
    plugins: [{ name: "copy-static", setup: (b) => b.onEnd(copyStatic) }],
  };

  if (watch) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
    if (app.name === "ae-cep") watchDir(JSX_DIR, copyStatic); // esbuild doesn't see .jsx files
  } else {
    await esbuild.build(options);
  }
  console.log(`✔ ${app.name} → dist/${app.name}`);
}

// Installer scripts and SETUP.txt go next to the panels, so dist/ is ready to zip and share.
cpSync(join(root, "installers"), join(root, "dist"), { recursive: true });
// SETUP.txt shows the version, so bug reports say which one people installed.
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const setup = join(root, "dist", "SETUP.txt");
writeFileSync(setup, readFileSync(setup, "utf8").replaceAll("{{VERSION}}", version));
console.log("✔ installers → dist/");
