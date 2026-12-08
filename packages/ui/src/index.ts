import { type IFileSystem, type IHostAdapter, type Settings, loadSettings, saveSettings } from "@kfk/core";
import { clear, h } from "./dom";
import { TOOLS } from "./tools/catalog";
import { renderForm } from "./tools/form";
import type { Category, StatusKind, ToolContext, ToolDef } from "./tools/types";

export { TOOLS } from "./tools/catalog";
export type { ToolDef } from "./tools/types";

export interface MountOptions {
  adapter: IHostAdapter;
  fs: IFileSystem;
  home: string;
  storage?: Storage;
}

const CATEGORY_ORDER: Category[] = ["Layout", "Animation", "Keyframes", "Expressions", "Text", "Utilities", "Cache"];

/** Tools that work in this host. */
export function toolsFor(adapter: IHostAdapter): ToolDef[] {
  return TOOLS.filter((t) => t.hosts.includes(adapter.host) && (!t.needsScripts || !!adapter.runTool));
}

/** Panel shell: a searchable tool library, and one tool view at a time. */
export function mountApp(root: HTMLElement, opts: MountOptions): void {
  const { adapter } = opts;
  const settings: Settings = loadSettings(opts.storage);
  const tools = toolsFor(adapter);

  const status = h("div", { class: "status" }, "Ready.");
  const setStatus = (msg: string, kind: StatusKind = "info") => {
    status.textContent = msg;
    status.className = `status ${kind}`;
  };
  const ctx: ToolContext = {
    adapter,
    fs: opts.fs,
    home: opts.home,
    settings,
    storage: opts.storage,
    persist: () => saveSettings(opts.storage, settings),
    setStatus,
    run: async (fn) => {
      try {
        await fn();
      } catch (e) {
        setStatus(e instanceof Error ? e.message : String(e), "error");
      }
    },
  };

  // Views are built on first open and kept, so a tool keeps its state when you come back.
  const views = new Map<string, { el: HTMLElement; onShow?: () => void }>();
  const viewFor = (t: ToolDef) => {
    let v = views.get(t.id);
    if (!v) {
      v = t.kind === "form" ? { el: renderForm(t, ctx) } : t.render(ctx);
      views.set(t.id, v);
    }
    return v;
  };

  const body = h("div", { class: "body" });
  const title = h("span", { class: "title" }, "Keyframe Kit");
  const back = h("button", { class: "back hidden", title: "All tools" }, "← Tools");
  back.addEventListener("click", () => showLibrary());

  clear(root);
  root.appendChild(
    h(
      "div",
      { class: "app" },
      h("div", { class: "header" }, h("div", { class: "row" }, back, title), h("span", { class: "host" }, adapter.displayName)),
      body,
      status,
    ),
  );

  // ---------- library ----------
  const search = h("input", { type: "text", class: "search", placeholder: "Search tools…" });
  const listing = h("div", { class: "library" });
  const library = h("div", {}, search, listing);
  search.addEventListener("input", renderLibrary);

  function renderLibrary(): void {
    clear(listing);
    const q = search.value.trim().toLowerCase();
    const matches = tools.filter((t) => !q || `${t.name} ${t.summary} ${t.category}`.toLowerCase().includes(q));
    if (!matches.length) listing.appendChild(h("div", { class: "empty" }, "No tool matches that search."));
    for (const cat of CATEGORY_ORDER) {
      const inCat = matches.filter((t) => t.category === cat);
      if (!inCat.length) continue;
      listing.appendChild(h("div", { class: "cat" }, cat));
      for (const t of inCat) {
        // A div, not a <button>: UXP buttons don't lay out block children reliably.
        const card = h("div", { class: "card", role: "button", tabindex: 0, "data-tool": t.id }, h("div", { class: "cardname" }, t.name), h("div", { class: "cardsum" }, t.summary));
        card.addEventListener("click", () => openTool(t.id));
        card.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") openTool(t.id);
        });
        listing.appendChild(card);
      }
    }
  }

  function showLibrary(): void {
    clear(body);
    body.appendChild(library);
    back.classList.add("hidden");
    title.textContent = "Keyframe Kit";
    setStatus(`${tools.length} tools. Pick one to start.`);
  }

  function openTool(id: string): void {
    const t = tools.find((x) => x.id === id);
    if (!t) return;
    const v = viewFor(t);
    clear(body);
    body.appendChild(v.el);
    back.classList.remove("hidden");
    title.textContent = t.name;
    setStatus("Ready.");
    v.onShow?.();
  }

  renderLibrary();
  showLibrary();
}
