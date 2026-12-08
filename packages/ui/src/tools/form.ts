import { busyButton, h } from "../dom";
import type { Field, FieldValues, FormTool, ToolContext } from "./types";

const STORE_PREFIX = "keyframekit.tool.";

/** Field defaults, overridden by values saved last time the tool was used. */
export function loadValues(tool: FormTool, storage?: Storage): FieldValues {
  const values: FieldValues = {};
  for (const f of tool.fields) values[f.key] = f.default;
  try {
    const raw = storage?.getItem(STORE_PREFIX + tool.id);
    const saved = raw ? (JSON.parse(raw) as FieldValues) : {};
    for (const f of tool.fields) {
      const v = saved[f.key];
      if (v !== undefined && typeof v === typeof f.default) values[f.key] = v;
    }
  } catch {
    /* corrupt or unavailable storage: keep defaults */
  }
  return values;
}

function saveValues(tool: FormTool, values: FieldValues, storage?: Storage): void {
  try {
    storage?.setItem(STORE_PREFIX + tool.id, JSON.stringify(values));
  } catch {
    /* storage unavailable */
  }
}

/** Clamps a number input to its field's min/max; falls back to the default. */
export function readNumber(f: Extract<Field, { type: "number" }>, raw: string): number {
  let n = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(n)) n = f.default;
  if (f.min !== undefined) n = Math.max(f.min, n);
  if (f.max !== undefined) n = Math.min(f.max, n);
  return n;
}

function fieldRow(f: Field, values: FieldValues, onChange: () => void): HTMLElement {
  const label = h("label", { class: "flabel" }, f.label);
  if (f.type === "select") {
    const sel = h("select", { class: "grow" });
    for (const [v, text] of f.options) sel.appendChild(h("option", { value: v }, text));
    sel.value = String(values[f.key]);
    sel.addEventListener("change", () => {
      values[f.key] = sel.value;
      onChange();
    });
    return h("div", { class: "row field" }, label, sel);
  }
  if (f.type === "checkbox") {
    const cb = h("input", { type: "checkbox", checked: !!values[f.key] });
    cb.addEventListener("change", () => {
      values[f.key] = cb.checked;
      onChange();
    });
    return h("div", { class: "row field" }, label, cb);
  }
  if (f.type === "text") {
    const input = h("input", { type: "text", class: "grow", value: String(values[f.key]), placeholder: f.placeholder });
    input.addEventListener("change", () => {
      values[f.key] = input.value;
      onChange();
    });
    return h("div", { class: "row field" }, label, input);
  }
  const input = h("input", { type: "number", class: "num", value: String(values[f.key]), min: f.min, max: f.max, step: f.step });
  input.addEventListener("change", () => {
    const n = readNumber(f, input.value);
    input.value = String(n);
    values[f.key] = n;
    onChange();
  });
  return h("div", { class: "row field" }, label, input, f.unit ? h("span", { class: "hint" }, f.unit) : null);
}

/** Builds the view for a form tool: fields, then one button per action. */
export function renderForm(tool: FormTool, ctx: ToolContext): HTMLElement {
  const values = loadValues(tool, ctx.storage);
  const save = () => saveValues(tool, values, ctx.storage);

  const buttons = tool.actions.map((a) => {
    const btn = busyButton(
      a.label,
      () =>
        ctx.run(async () => {
          if (!ctx.adapter.runTool) throw new Error(`${tool.name} is not available in ${ctx.adapter.displayName}.`);
          ctx.setStatus(`${a.label}…`);
          const msg = await ctx.adapter.runTool(a.fn, { ...values, ...a.args });
          ctx.setStatus(msg === "ok" ? "Done." : msg, "ok");
        }),
      a.primary ? "primary" : "",
    );
    if (a.title) btn.title = a.title;
    return btn;
  });

  return h(
    "div",
    { class: "section" },
    ...tool.fields.map((f) => fieldRow(f, values, save)),
    h("div", { class: tool.actionLayout === "grid3" ? "row actions grid3" : "row actions" }, ...buttons),
    tool.help ? h("div", { class: "hint" }, tool.help) : null,
  );
}
