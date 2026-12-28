import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  base: mode === "production" ? "/ppt/" : "/",
  server: { port: 3000, strictPort: true },
  build: { outDir: mode === "production" ? "dist/ppt" : "dist" },
}));
