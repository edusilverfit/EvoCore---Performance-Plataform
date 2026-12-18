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
      // vmThreads can fail to expose browser globals to jsdom in this suite.
      // The fork pool provides an isolated, fully supported DOM environment.
      pool: "forks",
      maxWorkers: 2,
      include: ["src/**/*.{test,spec}.{ts,tsx}"],
      setupFiles: ["./src/test/setup.ts"],
      clearMocks: true,
      restoreMocks: true,
      server: {
        deps: {
          inline: true,
        },
      },
      coverage: {
        provider: "v8",
        reporter: ["text", "html", "json-summary"],
        include: ["src/**/*.{ts,tsx}"],
        exclude: [
          "src/**/*.{test,spec}.{ts,tsx}",
          "src/test/**",
        ],
      },
    },
  })
);
