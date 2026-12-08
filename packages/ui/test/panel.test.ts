// @vitest-environment happy-dom
// The panel shell and every tool form, driven through the DOM with a fake host adapter.
import type { IHostAdapter } from "@kfk/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TOOLS, mountApp, toolsFor } from "../src/index";
import type { FormTool } from "../src/tools/types";

const fakeFs = { sep: "/" as const, caseInsensitive: false, exists: async () => false, list: async () => [], removeFile: async () => {}, removeDir: async () => {} };

function adapter(host: "aftereffects" | "premiere", runTool?: IHostAdapter["runTool"]): IHostAdapter {
  return {
    host,
    displayName: host === "aftereffects" ? "After Effects" : "Premiere Pro",
    canPurgeMemory: host === "aftereffects",
    getCacheLocations: async () => [],
    purgeMemory: async () => {},
    addAdjustmentLayer: async () => {},
    addTextLayer: async () => {},
    countLayers: async () => 2,
    removeLayers: async () => ({ removed: 2, skipped: 0 }),
    runTool,
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const $$ = (sel: string) => Array.from(document.querySelectorAll(sel)) as HTMLElement[];
const buttons = () => $$(".body button");
const byText = (label: string) => buttons().find((b) => b.textContent === label)!;
const status = () => $(".status").textContent;

let root: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>';
  root = document.getElementById("root")!;
  localStorage.clear();
});

function mount(a: IHostAdapter) {
  mountApp(root, { adapter: a, fs: fakeFs, home: "/home/u", storage: localStorage });
}
function open(id: string) {
  $(`[data-tool="${id}"]`).click();
}

describe("tool catalog", () => {
  it("has unique ids and every form tool has at least one action", () => {
    const ids = TOOLS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TOOLS) if (t.kind === "form") expect(t.actions.length).toBeGreaterThan(0);
  });

  it("only calls kfk_* host functions, and field defaults fit their limits", () => {
    for (const t of TOOLS.filter((x): x is FormTool => x.kind === "form")) {
      for (const a of t.actions) expect(a.fn).toMatch(/^kfk_[A-Za-z0-9]+$/);
      for (const f of t.fields) {
        if (f.type === "number") {
          if (f.min !== undefined) expect(f.default).toBeGreaterThanOrEqual(f.min);
          if (f.max !== undefined) expect(f.default).toBeLessThanOrEqual(f.max);
        }
        if (f.type === "select") expect(f.options.map(([v]) => v)).toContain(f.default);
      }
    }
  });

  it("After Effects gets every tool; Premiere only the ones it supports", () => {
    expect(toolsFor(adapter("aftereffects", async () => "ok")).length).toBe(TOOLS.length);
    expect(toolsFor(adapter("premiere")).map((t) => t.id).sort()).toEqual(["cache", "layers"]);
  });
});

describe("library", () => {
  it("lists tools by category and filters by search", () => {
    mount(adapter("aftereffects", async () => "ok"));
    expect($$(".card").length).toBe(TOOLS.length);
    expect($$(".cat").map((c) => c.textContent)).toEqual(["Layout", "Animation", "Keyframes", "Expressions", "Text", "Utilities", "Cache"]);
    const search = $(".search") as HTMLInputElement;
    search.value = "wiggle";
    search.dispatchEvent(new Event("input"));
    expect($$(".card").map((c) => c.dataset.tool)).toEqual(["expressions"]);
    search.value = "zzz";
    search.dispatchEvent(new Event("input"));
    expect($(".empty").textContent).toContain("No tool");
  });

  it("opens a tool and goes back, keeping the tool's state", () => {
    mount(adapter("aftereffects", async () => "ok"));
    open("grid");
    expect($(".title").textContent).toBe("Grid Layout");
    const cols = $$(".body input")[0] as HTMLInputElement;
    cols.value = "4";
    cols.dispatchEvent(new Event("change"));
    $("button.back").click();
    expect($$(".card").length).toBe(TOOLS.length);
    open("grid");
    expect(($$(".body input")[0] as HTMLInputElement).value).toBe("4");
  });

  it("Premiere shows only cache and quick layers", () => {
    mount(adapter("premiere"));
    expect($$(".card").map((c) => c.dataset.tool).sort()).toEqual(["cache", "layers"]);
  });
});

describe("form tools", () => {
  const formTools = TOOLS.filter((t): t is FormTool => t.kind === "form");

  it.each(formTools.map((t) => [t.id, t] as const))("%s: every button calls its host function with the form values", async (_id, tool) => {
    const runTool = vi.fn(async () => "Did it.");
    mount(adapter("aftereffects", runTool));
    open(tool.id);
    for (const action of tool.actions) {
      runTool.mockClear();
      byText(action.label).click();
      await flush();
      expect(runTool).toHaveBeenCalledTimes(1);
      const [fn, opts] = runTool.mock.calls[0] as unknown as [string, Record<string, unknown>];
      expect(fn).toBe(action.fn);
      for (const f of tool.fields) expect(f.key in opts).toBe(true);
      for (const [k, v] of Object.entries(action.args ?? {})) expect(opts[k]).toBe(v);
      expect(status()).toBe("Did it.");
    }
  });

  it("number inputs clamp to their limits and are saved", async () => {
    const runTool = vi.fn(async () => "ok");
    mount(adapter("aftereffects", runTool));
    open("ease");
    const easeIn = $$(".body input")[0] as HTMLInputElement;
    easeIn.value = "250";
    easeIn.dispatchEvent(new Event("change"));
    expect(easeIn.value).toBe("100");
    easeIn.value = "abc";
    easeIn.dispatchEvent(new Event("change"));
    expect(easeIn.value).toBe("60");
    byText("Apply custom").click();
    await flush();
    expect((runTool.mock.calls[0] as unknown[])[1]).toMatchObject({ easeIn: 60, type: "bezier" });
    expect(status()).toBe("Done.");
    expect(JSON.parse(localStorage.getItem("keyframekit.tool.ease")!)).toMatchObject({ easeIn: 60 });
  });

  it("selects, text and checkboxes reach the host", async () => {
    const runTool = vi.fn(async () => "ok");
    mount(adapter("aftereffects", runTool));
    open("counter");
    const prefix = $$(".body input[type=text]")[0] as HTMLInputElement;
    prefix.value = "$";
    prefix.dispatchEvent(new Event("change"));
    const commas = $(".body input[type=checkbox]") as HTMLInputElement;
    commas.checked = false;
    commas.dispatchEvent(new Event("change"));
    byText("Add counter").click();
    await flush();
    expect((runTool.mock.calls[0] as unknown[])[1]).toMatchObject({ prefix: "$", commas: false, to: 1000 });

  });

  it("restores saved values and ignores corrupt or wrongly typed ones", () => {
    localStorage.setItem("keyframekit.tool.grid", JSON.stringify({ cols: 3, gap: "x", anim: "fade" }));
    localStorage.setItem("keyframekit.tool.ease", "{not json");
    mount(adapter("aftereffects", async () => "ok"));
    open("grid");
    const inputs = $$(".body input") as HTMLInputElement[];
    expect(inputs[0].value).toBe("3");
    expect(inputs[2].value).toBe("20");
    expect(($$(".body select")[2] as HTMLSelectElement).value).toBe("fade");
  });

  it("shows host errors in the status bar and re-enables the button", async () => {
    mount(adapter("aftereffects", async () => Promise.reject(new Error("Select one or more unlocked layers in the timeline."))));
    open("rename");
    const btn = byText("Rename") as HTMLButtonElement;
    btn.click();
    await flush();
    expect(status()).toBe("Select one or more unlocked layers in the timeline.");
    expect($(".status").className).toContain("error");
    expect(btn.disabled).toBe(false);
  });
});

describe("custom tools", () => {
  it("quick layers refreshes counts when opened and removes after confirming", async () => {
    const a = adapter("aftereffects", async () => "ok");
    const remove = vi.spyOn(a, "removeLayers");
    mount(a);
    open("layers");
    await flush();
    expect($$(".body .size").map((s) => s.textContent)).toEqual(["2", "2"]);
    const rm = buttons().filter((b) => b.textContent === "Remove all")[0];
    rm.click();
    expect(remove).not.toHaveBeenCalled();
    rm.click();
    await flush();
    expect(remove).toHaveBeenCalledWith("adjustment");
  });

  it("cache cleaner scans and reports", async () => {
    mount(adapter("premiere"));
    open("cache");
    byText("Scan").click();
    await flush();
    expect(status()).toContain("Scan complete");
  });
});
