import { defineConfig } from "cf/config";
import * as entrypoint from "./src/worker.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "inoor-hadith-mcp",
    entrypoint,
    compatibilityDate: "2026-12-14",
    compatibilityFlags: ["nodejs_compat"],
    workersDev: true,
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
  },
});
