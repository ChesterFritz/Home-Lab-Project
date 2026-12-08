import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";

// Builds into ../static, which install.sh / deploy.sh copy to the Pi.
// `npm run dev` proxies the API to the running panel on the Pi.
export default defineConfig({
  base: "./",
  plugins: [svelte(), tailwindcss()],
  build: { outDir: "../static", emptyOutDir: true, assetsDir: "assets", assetsInlineLimit: 0 },
  server: { proxy: { "/api": "http://192.168.18.28:8095" } },
});
