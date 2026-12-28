import { defineConfig } from "vite";

export default defineConfig({
  base: "/SketchRush-AI/",
  worker: { format: "es" },
  optimizeDeps: { exclude: ["web-txt2img"] },
  build: { outDir: "dist", emptyOutDir: true }
});
