import legacy from "@vitejs/plugin-legacy";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => {
  return {
    base: mode === "production" ? "/ppt/" : "/",
    plugins: [
      legacy({
        targets: ["defaults", "not IE 11"],
      }),
    ],
    server: {
      port: 3000,
      watch: {
        usePolling: true,
      },
    },
    build: {
      outDir: mode === "production" ? "dist/ppt" : "dist",
    },
  };
});
