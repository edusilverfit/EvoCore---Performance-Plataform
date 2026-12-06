import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.ts";

const sharedNodeModules = resolve(
  fileURLToPath(new URL("../node_modules", import.meta.url))
);

export default mergeConfig(
  viteConfig,
  defineConfig({
    resolve: {
      dedupe: ["react", "react-dom"],
      alias: [
        {
          find: /^react$/,
          replacement: resolve(sharedNodeModules, "react/index.js"),
        },
        {
          find: /^react\/jsx-runtime$/,
          replacement: resolve(sharedNodeModules, "react/jsx-runtime.js"),
        },
        {
          find: /^react\/jsx-dev-runtime$/,
          replacement: resolve(sharedNodeModules, "react/jsx-dev-runtime.js"),
        },
        {
          find: /^react-dom$/,
          replacement: resolve(sharedNodeModules, "react-dom/index.js"),
        },
        {
          find: /^react-dom\/client$/,
          replacement: resolve(sharedNodeModules, "react-dom/client.js"),
        },
        {
          find: /^react-dom\/test-utils$/,
          replacement: resolve(sharedNodeModules, "react-dom/test-utils.js"),
        },
      ],
    },
    test: {
      environment: "jsdom",

      pool: "vmThreads",
      
      include: ["src/**/*.{test,spec}.{ts,tsx}"],
      setupFiles: ["./src/test/setup.ts"],
      clearMocks: true,
      restoreMocks: true,
      server: {
        deps: {
          inline: true,
        },
      },
    },
  })
);
