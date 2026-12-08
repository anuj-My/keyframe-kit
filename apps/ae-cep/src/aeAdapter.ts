import {
  type CacheLocation,
  type IHostAdapter,
  type LayerKind,
  type PathEnv,
  sharedMediaCacheLocations,
} from "@kfk/core";

/** Run an ExtendScript expression in After Effects and return its string result. */
export function evalScript(code: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const cep = (window as any).__adobe_cep__;
    if (!cep) {
      reject(new Error("Not running inside After Effects (CEP bridge missing)."));
      return;
    }
    cep.evalScript(code, (res: string) => {
      if (typeof res === "string" && res.startsWith("ERR:")) reject(new Error(res.slice(4)));
      else if (res === "EvalScript error.") reject(new Error("After Effects script error. Reinstall the panel and restart After Effects."));
      else resolve(res);
    });
  });
}

/** Tool scripts are the kfk_* functions in jsx/host.jsx. JSON is valid ExtendScript, so options pass as a literal. */
const TOOL_FN = /^kfk_[A-Za-z0-9]+$/;

export function createAeAdapter(env: PathEnv): IHostAdapter {
  return {
    host: "aftereffects",
    displayName: "After Effects",
    canPurgeMemory: true,
    layersHint: "Works on the active composition. Layers start at the playhead. Locked layers are skipped. Each action is one undo step.",

    cacheHint:
      "To clean the AE Disk Cache, copy its folder from Preferences > Media & Disk Cache and add it below.",

    async getCacheLocations(): Promise<CacheLocation[]> {
      return sharedMediaCacheLocations(env);
    },

    async purgeMemory() {
      await evalScript("kfk_purge()");
    },

    async addAdjustmentLayer(opts) {
      await evalScript(`kfk_addAdjustment(${num(opts.durationSeconds)})`);
    },

    async addTextLayer(opts) {
      await evalScript(`kfk_addText(${toLiteral(opts.text ?? "")}, ${num(opts.durationSeconds)})`);
    },

    async countLayers(kind: LayerKind) {
      return Number(await evalScript(`kfk_count(${JSON.stringify(kind)})`)) || 0;
    },

    async removeLayers(kind: LayerKind) {
      const [removed, skipped] = (await evalScript(`kfk_remove(${JSON.stringify(kind)})`)).split(",").map(Number);
      return { removed: removed || 0, skipped: skipped || 0 };
    },

    async runTool(fn, opts) {
      if (!TOOL_FN.test(fn)) throw new Error(`Not a tool function: ${fn}`);
      return evalScript(`${fn}(${toLiteral(opts)})`);
    },
  };
}

/** JSON as an ExtendScript literal. JSON allows U+2028/U+2029 in strings, ES3 does not. */
export function toLiteral(value: unknown): string {
  return JSON.stringify(value).split(String.fromCharCode(0x2028)).join("\\u2028").split(String.fromCharCode(0x2029)).join("\\u2029");
}

function num(n: number | undefined): number {
  return Number.isFinite(n) ? Number(n) : 0;
}
