import { defineConfig, loadEnv } from "vite";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { brand } from "./vite.brand";

const envDir = "..";

export default defineConfig(({ mode }) => {
  const origin = loadEnv(mode, envDir, "VITE_").VITE_DEV_ORIGIN || "https://orbit.chlipala.dev";
  return {
    envDir,
    plugins: [react(), brand({ manifest: true })],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    // Lightning CSS (domyślny minifikator CSS w Vite 8) gubi `backdrop-filter`, gdy po nim stoi `-webkit-backdrop-filter`
    // (games.css), i Chromium z Firefoksem tracą rozmycie. esbuild zostawia obie deklaracje, jak w Vite 7.
    build: { cssMinify: "esbuild" },
    server: {
      proxy: {
        "/v1": { target: origin, changeOrigin: true },
        "/media": { target: origin, changeOrigin: true },
      },
    },
  };
});
