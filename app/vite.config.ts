import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Tauri expects a fixed dev port; `clearScreen: false` keeps Rust logs visible.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 5199,
    strictPort: true,
    host: "127.0.0.1",
  },
  build: {
    target: "es2022",
    outDir: "dist",
    sourcemap: false,
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx,js}"],
    globals: true,
    setupFiles: ["src/test/setup.ts"],
    server: {
      deps: {
        // Excalidraw ships raw JSON imports (open-color) that Node's ESM
        // loader rejects without import attributes — process them via Vite.
        inline: [/@excalidraw\//, /open-color/],
      },
    },
  },
});
