import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: "harness",
  base: "./",
  define: {
    "import.meta.env.VITE_COGNITO_REGION": JSON.stringify("eu-central-1"),
    "import.meta.env.VITE_COGNITO_CLIENT_ID": JSON.stringify("harness"),
    "import.meta.env.VITE_WS_URL": JSON.stringify(""),
  },
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    outDir: "../dist-harness",
    emptyOutDir: true,
    cssMinify: "esbuild",
    rolldownOptions: {
      input: {
        index: fileURLToPath(new URL("./harness/index.html", import.meta.url)),
        app: fileURLToPath(new URL("./harness/app.html", import.meta.url)),
      },
    },
  },
});
