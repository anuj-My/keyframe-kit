import { busyButton, confirmButton, h } from "../dom";
import type { CustomTool, ToolContext } from "./types";

export const layersTool: CustomTool = {
  id: "layers",
  name: "Quick Layers",
  category: "Utilities",
  summary: "One-click adjustment and text layers. Count and remove them in bulk.",
  hosts: ["aftereffects", "premiere"],
  kind: "custom",
  render,
};

function render(ctx: ToolContext) {
  const { adapter, settings, persist, setStatus, run } = ctx;

  const durInput = h("input", { type: "number", min: 0, value: settings.layerDurationSeconds, class: "num" });
  durInput.addEventListener("change", () => {
    settings.layerDurationSeconds = Math.max(0, Number(durInput.value) || 0);
    persist();
  });
  const textInput = h("input", { type: "text", value: settings.defaultText, class: "grow" });
  textInput.addEventListener("change", () => {
    settings.defaultText = textInput.value;
    persist();
  });

  const adjCount = h("span", { class: "size" }, "–");
  const textCount = h("span", { class: "size" }, "–");

  async function refreshCounts(): Promise<void> {
    const [a, t] = await Promise.all([adapter.countLayers("adjustment"), adapter.countLayers("text")]);
    adjCount.textContent = String(a);
    textCount.textContent = String(t);
  }

  const removeBtn = (kind: "adjustment" | "text", label: string) =>
    confirmButton("Remove all", () => "Click again to remove", () =>
      run(async () => {
        const r = await adapter.removeLayers(kind);
        await refreshCounts();
        setStatus(`Removed ${r.removed} ${label}.` + (r.skipped ? ` ${r.skipped} locked/skipped.` : ""), "ok");
      }),
    );

  const el = h(
    "div",
    { class: "section" },
    h("div", { class: "row" }, h("label", {}, "Duration (s)"), durInput, h("span", { class: "hint" }, "0 = full length")),
    h("div", { class: "row" }, h("label", {}, "Text"), textInput),
    h(
      "div",
      { class: "row" },
      busyButton(
        "+ Adjustment layer",
        () =>
          run(async () => {
            await adapter.addAdjustmentLayer({ durationSeconds: settings.layerDurationSeconds });
            await refreshCounts();
            setStatus("Adjustment layer added.", "ok");
          }),
        "primary",
      ),
      busyButton(
        "+ Text layer",
        () =>
          run(async () => {
            await adapter.addTextLayer({ durationSeconds: settings.layerDurationSeconds, text: settings.defaultText });
            await refreshCounts();
            setStatus("Text layer added.", "ok");
          }),
        "primary",
      ),
    ),
    h("div", { class: "item" }, h("div", { class: "row" }, h("span", { class: "label grow" }, "Adjustment layers"), adjCount, removeBtn("adjustment", "adjustment layers"))),
    h("div", { class: "item" }, h("div", { class: "row" }, h("span", { class: "label grow" }, "Text layers"), textCount, removeBtn("text", "text layers"))),
    h("div", { class: "row" }, busyButton("Refresh counts", () => run(refreshCounts))),
    adapter.layersHint ? h("div", { class: "hint" }, adapter.layersHint) : null,
  );

  return { el, onShow: () => void run(refreshCounts) };
}
