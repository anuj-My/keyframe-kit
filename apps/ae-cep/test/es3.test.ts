// ExtendScript is ES3. These checks catch syntax and built-ins After Effects would reject.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "acorn";
import { describe, expect, it } from "vitest";
import { JSX_DIR, joinJsx } from "../../../scripts/jsx.mjs";

const files = readdirSync(JSX_DIR).filter((f) => f.endsWith(".jsx"));

/** ES5+ calls with no ExtendScript equivalent. String#indexOf is ES1, so only flag array-looking uses. */
const FORBIDDEN: [RegExp, string][] = [
  [/\bJSON\./, "JSON (not built into ExtendScript)"],
  [/\bObject\.(keys|create|assign|entries|defineProperty)\b/, "Object.* from ES5+"],
  [/\.(forEach|map|filter|reduce|some|every|find|includes)\(/, "Array ES5+ method"],
  [/\.trim\(\)/, "String#trim"],
  [/\.bind\(/, "Function#bind"],
  [/\bArray\.isArray\b/, "Array.isArray"],
  [/\bDate\.now\b/, "Date.now"],
  [/\b(let|const)\s/, "let/const"],
  [/=>/, "arrow function"],
  [/`/, "template literal"],
];

/** Strips comments, regex literals and strings so the patterns only see code. */
function codeOnly(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, "''");
}

describe("host scripts are ES3", () => {
  it.each(files)("%s parses as ECMAScript 3", (f) => {
    const src = readFileSync(join(JSX_DIR, f), "utf8");
    expect(() => parse(src, { ecmaVersion: 3, sourceType: "script", allowReserved: false })).not.toThrow();
  });

  it.each(files)("%s uses no ES5+ built-ins", (f) => {
    const code = codeOnly(readFileSync(join(JSX_DIR, f), "utf8"));
    const hits = FORBIDDEN.filter(([re]) => re.test(code)).map(([, what]) => what);
    expect(hits).toEqual([]);
  });

  it("the joined host.jsx parses and puts util.jsx first", () => {
    const joined = joinJsx();
    expect(() => parse(joined, { ecmaVersion: 3, allowReserved: false })).not.toThrow();
    expect(joined.startsWith("// ---- util.jsx ----")).toBe(true);
  });

  it("the ES5 checks really catch ES5 code", () => {
    const bad = "var a = [1].map(function (x) { return x; }); var b = JSON.stringify(a); let c = 1;";
    const hits = FORBIDDEN.filter(([re]) => re.test(codeOnly(bad)));
    expect(hits.length).toBe(3);
    expect(FORBIDDEN.some(([re]) => re.test(codeOnly('var s = "a.map(x)"; // JSON.parse')))).toBe(false);
  });

  it("no two files define the same function", () => {
    const names = joinJsx().match(/^function (\w+)/gm)!.map((s) => s.slice(9));
    const dupes = names.filter((n, i) => names.indexOf(n) !== i);
    expect(dupes).toEqual([]);
  });
});
