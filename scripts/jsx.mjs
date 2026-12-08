// Joins the After Effects host scripts into one file. Used by build.mjs and the tests.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const JSX_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "apps", "ae-cep", "jsx");

/**
 * After Effects loads a single ExtendScript file (ScriptPath in manifest.xml), so
 * apps/ae-cep/jsx/*.jsx are joined: util.jsx first (shared helpers), then the rest alphabetically.
 */
export function joinJsx(dir = JSX_DIR) {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".jsx"))
    .sort((a, b) => (a === "util.jsx" ? -1 : b === "util.jsx" ? 1 : a.localeCompare(b)));
  return files.map((f) => `// ---- ${f} ----\n` + readFileSync(join(dir, f), "utf8")).join("\n");
}
