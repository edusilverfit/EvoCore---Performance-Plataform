import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.ts";

export default mergeConfig(
  viteConfig,
  defineConfig({
    resolve: {
      dedupe: ["react", "react-dom"],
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