import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Temesጦ — Focus Workspace",
        short_name: "Temesጦ",
        description: "Calm, distraction-free focus timer, calendar, thoughts, planner, and analytics.",
        theme_color: "#0b100d",
        background_color: "#0b100d",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        // Keep initial PWA install lightweight; lazy-loaded Excalidraw caches on demand
        globPatterns: ["**/*.{html,woff2}", "assets/index-*.{js,css}"],
        runtimeCaching: [
          {
            urlPattern: /^\/api\//,
            handler: "NetworkOnly",
          },
        ],
      },
    }),
  ],
  server: {
    port: 3000,
    strictPort: false,
    proxy: {
      "/api": {
        target: "http://localhost:7070",
        changeOrigin: true,
      },
    },
  },
});
