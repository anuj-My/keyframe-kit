// @vitest-environment happy-dom
// End to end: the real panel UI and AE adapter, talking through a fake CEP bridge to the
// real joined host.jsx running against the simulated AE. Only After Effects itself is fake.
import { TOOLS, mountApp } from "@kfk/ui";
import { beforeEach, describe, expect, it } from "vitest";
import { joinJsx } from "../../../scripts/jsx.mjs";
import { createAeAdapter, toLiteral } from "../src/aeAdapter";
import { type CompItem, type Host, loadHost, newComp, solids, tf } from "./aeMock";

const SOURCE = joinJsx();
const fakeFs = { sep: "/" as const, caseInsensitive: false, exists: async () => false, list: async () => [], removeFile: async () => {}, removeDir: async () => {} };

let host: Host;
let comp: CompItem;
const scripts: string[] = [];

const flush = () => new Promise((r) => setTimeout(r, 0));
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const button = (label: string) => Array.from(document.querySelectorAll(".body button")).find((b) => b.textContent === label) as HTMLElement;
const status = () => $(".status").textContent;

beforeEach(() => {
  host = loadHost(SOURCE);
  comp = newComp();
  scripts.length = 0;
  // CEP's bridge: evalScript(code, callback) runs ExtendScript and hands back a string.
  (window as any).__adobe_cep__ = {
    evalScript(code: string, cb: (r: string) => void) {
      scripts.push(code);
      let r: string;
      try {
        r = host.eval(code);
      } catch {
        r = "EvalScript error.";
      }
      setTimeout(() => cb(r), 0);
    },
  };
  document.body.innerHTML = '<div id="root"></div>';
  localStorage.clear();
  mountApp(document.getElementById("root")!, {
    adapter: createAeAdapter({ platform: "win32", home: "C:/Users/u", appData: "C:/Users/u/AppData/Roaming" }),
    fs: fakeFs,
    home: "C:/Users/u",
    storage: localStorage,
  });
});

function open(id: string) {
  $(`[data-tool="${id}"]`).click();
}

describe("panel → After Effects", () => {
  it("Grid Layout button arranges the selected layers", async () => {
    const ls = solids(comp, 4);
    open("grid");
    button("Make grid").click();
    await flush();
    await flush();
    expect(status()).toBe("Arranged 4 layers in a 2 x 2 grid.");
    expect(scripts[0]).toMatch(/^kfk_grid\(\{"cols":0,"rows":0,"gap":20,/);
    expect(tf(ls[0], "ADBE Opacity").numKeys).toBe(2); // default "pop" animation
    expect(tf(ls[0], "ADBE Scale").numKeys).toBe(3);
  });

  it("errors from the script show in the status bar", async () => {
    open("stagger");
    button("Stagger").click();
    await flush();
    await flush();
    expect(status()).toBe("Select at least 2 unlocked layers in the timeline.");
    expect($(".status").className).toContain("error");
  });

  it("text with quotes, backslashes and line separators reaches the script intact", async () => {
    const [l] = solids(comp, 1);
    open("rename");
    const name = document.querySelector(".body input[type=text]") as HTMLInputElement;
    const tricky = 'He said "hi" \\ ok\u2028line';
    name.value = tricky;
    name.dispatchEvent(new Event("change"));
    button("Rename").click();
    await flush();
    await flush();
    expect(l.name).toBe(`${tricky} 01`);
  });

  it("every form tool round-trips without a script error", async () => {
    const ids = Array.from(document.querySelectorAll("[data-tool]")).map((c) => (c as HTMLElement).dataset.tool!);
    let clicked = 0;
    for (const id of ids.filter((x) => x !== "cache" && x !== "layers")) {
      $("button.back").click?.();
      open(id);
      for (const b of Array.from(document.querySelectorAll(".body .actions button")) as HTMLElement[]) {
        // Fresh scene for each button: 3 layers, keyframed and selected, so every tool has work to do.
        host = loadHost(SOURCE);
        comp = newComp();
        const ls = solids(comp, 3, 400, 300);
        for (const l of ls) {
          const r = tf(l, "ADBE Rotate Z");
          r.setValueAtTime(0, 0);
          r.setValueAtTime(1, 45);
          r.keys.forEach((k) => (k.selected = true));
          r.isSelected = true;
        }
        b.click();
        await flush();
        await flush();
        expect({ id, button: b.textContent, status: $(".status").className }).toEqual({ id, button: b.textContent, status: "status ok" });
        expect(host.app.undoDepth).toBe(0);
        clicked++;
      }
    }
    // 10 form tools; anchor (9) + align (9) + ease (8) + expressions (7) + … buttons.
    expect(clicked).toBe(TOOLS.filter((t) => t.kind === "form").reduce((n, t) => n + (t.kind === "form" ? t.actions.length : 0), 0));
    expect(clicked).toBeGreaterThan(40);
  });

  it("quick layers use the positional host functions", async () => {
    open("layers");
    await flush();
    button("+ Adjustment layer").click();
    await flush();
    await flush();
    expect(comp.layerList.some((l) => l.adjustmentLayer)).toBe(true);
    expect(status()).toBe("Adjustment layer added.");
  });

  it("toLiteral escapes U+2028/2029 so ExtendScript can parse it", () => {
    expect(toLiteral({ s: "a\u2028b\u2029c" })).toBe('{"s":"a\\u2028b\\u2029c"}');
  });
});
