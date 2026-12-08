import { type CacheLocation, type ScanResult, customLocation, deleteScanned, formatBytes, scanLocation } from "@kfk/core";
import { busyButton, clear, confirmButton, h } from "../dom";
import type { CustomTool, ToolContext } from "./types";

export const cacheTool: CustomTool = {
  id: "cache",
  name: "Cache Cleaner",
  category: "Cache",
  summary: "Measure and safely delete Media Cache, previews and disk cache.",
  hosts: ["aftereffects", "premiere"],
  kind: "custom",
  render,
};

function render(ctx: ToolContext) {
  const { adapter, fs, home, settings, persist, setStatus, run } = ctx;
  let scans: ScanResult[] = [];
  const selected = new Set<string>();

  const ageInput = h("input", { type: "number", min: 0, value: settings.olderThanDays, class: "num" });
  ageInput.addEventListener("change", () => {
    settings.olderThanDays = Math.max(0, Math.floor(Number(ageInput.value) || 0));
    ageInput.value = String(settings.olderThanDays);
    persist();
    scans = [];
    renderList();
  });

  const list = h("div", { class: "list" });
  const totalLabel = h("span", { class: "total" }, "");

  const customInput = h("input", { type: "text", placeholder: "Add a cache folder path…", class: "grow" });
  const addCustom = h("button", {}, "Add");
  addCustom.addEventListener("click", () => {
    const p = customInput.value.trim();
    if (!p) return;
    if (!settings.customPaths.includes(p)) settings.customPaths.push(p);
    customInput.value = "";
    persist();
    void run(scanAll);
  });

  const deleteBtn = confirmButton(
    "Delete selected",
    () => `Click again to delete ${formatBytes(selectedBytes())}`,
    () => run(deleteSelected),
  );

  const el = h(
    "div",
    { class: "section" },
    h("div", { class: "row" }, h("label", {}, "Only files older than"), ageInput, h("label", {}, "days")),
    h("div", { class: "hint" }, "0 = delete everything. Close projects you are not using first. Shared caches are rebuilt automatically."),
    h("div", { class: "row" }, busyButton("Scan", () => run(scanAll), "primary"), totalLabel),
    list,
    adapter.cacheHint ? h("div", { class: "hint" }, adapter.cacheHint) : null,
    h("div", { class: "row" }, customInput, addCustom),
    h(
      "div",
      { class: "row" },
      deleteBtn,
      adapter.canPurgeMemory
        ? busyButton("Purge RAM", () =>
            run(async () => {
              await adapter.purgeMemory();
              setStatus("RAM caches purged.", "ok");
            }),
          )
        : null,
    ),
  );

  async function locations(): Promise<CacheLocation[]> {
    const base = await adapter.getCacheLocations();
    const custom = settings.customPaths.map((p, i) => customLocation(p, i));
    const seen = new Set<string>();
    return [...base, ...custom].filter((l) => {
      const k = fs.caseInsensitive ? l.path.toLowerCase() : l.path;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  async function scanAll(): Promise<void> {
    setStatus("Scanning…");
    const locs = await locations();
    const now = Date.now();
    scans = [];
    for (const loc of locs) {
      setStatus(`Scanning ${loc.label}…`);
      scans.push(await scanLocation(fs, loc, { olderThanDays: settings.olderThanDays, now }, home));
    }
    selected.clear();
    for (const s of scans) if (s.exists && s.safe && s.files.length) selected.add(s.location.id);
    renderList();
    const total = scans.reduce((a, s) => a + s.totalBytes, 0);
    setStatus(`Scan complete: ${formatBytes(total)} can be freed.`, "ok");
  }

  function selectedBytes(): number {
    return scans.filter((s) => selected.has(s.location.id)).reduce((a, s) => a + s.totalBytes, 0);
  }

  async function deleteSelected(): Promise<void> {
    const targets = scans.filter((s) => selected.has(s.location.id));
    if (!targets.length) {
      setStatus("Nothing selected. Run a scan first.", "error");
      return;
    }
    let freed = 0;
    let deleted = 0;
    let skipped = 0;
    for (const s of targets) {
      const r = await deleteScanned(fs, s, home, (done, total) => setStatus(`Deleting ${s.location.label}: ${done}/${total}…`));
      freed += r.freedBytes;
      deleted += r.deletedFiles;
      skipped += r.skipped;
    }
    await scanAll();
    setStatus(`Freed ${formatBytes(freed)} (${deleted} files).` + (skipped ? ` ${skipped} files were in use and skipped.` : ""), "ok");
  }

  function renderList(): void {
    clear(list);
    if (!scans.length) {
      list.appendChild(h("div", { class: "empty" }, "Click Scan to measure the cache folders."));
      totalLabel.textContent = "";
      return;
    }
    for (const s of scans) {
      const loc = s.location;
      const cb = h("input", { type: "checkbox", checked: selected.has(loc.id) });
      cb.disabled = !s.exists || !s.safe || !s.files.length;
      cb.addEventListener("change", () => {
        if (cb.checked) selected.add(loc.id);
        else selected.delete(loc.id);
        updateTotal();
      });
      const size = !s.safe ? "blocked" : !s.exists ? "not found" : `${formatBytes(s.totalBytes)} · ${s.files.length} files`;
      const removeCustom =
        loc.kind === "custom"
          ? (() => {
              const b = h("button", { class: "icon", title: "Remove folder" }, "×");
              b.addEventListener("click", () => {
                settings.customPaths = settings.customPaths.filter((p) => p !== loc.path);
                persist();
                scans = scans.filter((x) => x !== s);
                selected.delete(loc.id);
                renderList();
              });
              return b;
            })()
          : null;
      list.appendChild(
        h(
          "div",
          { class: "item" },
          h("div", { class: "row" }, cb, h("span", { class: "label grow" }, loc.label), h("span", { class: "size" }, size), removeCustom),
          h("div", { class: "path", title: loc.hint || "" }, loc.path),
          s.errors.length && !s.safe ? h("div", { class: "warn" }, s.errors[0]) : null,
        ),
      );
    }
    updateTotal();
  }

  function updateTotal(): void {
    totalLabel.textContent = scans.length ? `Selected: ${formatBytes(selectedBytes())}` : "";
  }

  renderList();
  return { el };
}
