import { defineConfig } from "vite";
import { resolve } from "node:path";
export default defineConfig({
  build: {
    rollupOptions: {
      output: { manualChunks: { motion: ["gsap"], validation: ["zod"] } },
    },
  },
  server: {
    host: "127.0.0.1",
    strictPort: true,
    proxy: { "/api": { target: "http://127.0.0.1:4100", changeOrigin: false } },
    fs: {
      allow: ["client", "shared", "node_modules"].map((dir) => resolve(dir)),
    },
  },
});
