import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  publicDir: false,
  base: mode === "demo" ? "./" : mode === "production" ? "/ppt/" : "/",
  server: { port: 3000, strictPort: true },
  build: { outDir: mode === "demo" ? "dist/demo" : "dist/ppt" },
}));
