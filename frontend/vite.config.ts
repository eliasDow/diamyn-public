import { defineConfig } from "vite";

export default defineConfig(({ mode, command }) => ({
  publicDir: command === "serve" ? process.env.DIAMYN_DEMO_DIR : undefined,
  base: mode === "production" ? "/ppt/" : "/",
  server: { port: 3000, strictPort: true },
  build: { outDir: mode === "production" ? "dist/ppt" : "dist" },
}));
