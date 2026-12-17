import { fileURLToPath, URL } from "node:url";

import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { wefterDevtools } from "@wefterjs/devtools";

export default defineConfig(({ mode }) => ({
  plugins: [vue(), tailwindcss(), wefterDevtools()],
  resolve: {
    dedupe: ["@wefterjs/core"],
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: loadEnv(mode, process.cwd(), "").API_PROXY_TARGET || "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
}));
