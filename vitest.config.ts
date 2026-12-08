import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Same aliases as tsconfig.json "paths".
export default defineConfig({
  resolve: {
    alias: {
      "@kfk/core": fileURLToPath(new URL("packages/core/src/index.ts", import.meta.url)),
      "@kfk/ui": fileURLToPath(new URL("packages/ui/src/index.ts", import.meta.url)),
    },
  },
});
