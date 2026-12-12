// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    preview: {
      host: "0.0.0.0",
      port: 3001,
      allowedHosts: ["chatbotflex.com.br", "www.chatbotflex.com.br"],
    },
    plugins: [
      // PWA com modo offline (pedido explícito). O registro do service worker
      // acontece apenas via src/shared/pwa/register-sw.ts, nunca em dev/preview.
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: null,
        devOptions: { enabled: false },
        filename: "sw.js",
        manifest: false, // manifesto servido de public/manifest.webmanifest
        workbox: {
          importScripts: ["/push-worker.js"],
          navigateFallback: null,
          globDirectory: ".output/public",
          swDest: ".output/public/sw.js",
          globPatterns: ["**/*.{js,css,wasm,png,svg,ico,webmanifest}"],
          // Decodificador de áudio do Safari é grande e carregado só sob demanda.
          globIgnores: ["**/opus-*.js"],
          navigateFallbackDenylist: [/^\/~oauth/, /^\/api\//],
          runtimeCaching: [
            {
              // Navegações/HTML sempre tentam a rede primeiro.
              urlPattern: ({ request }: { request: Request }) => request.mode === "navigate",
              handler: "NetworkFirst",
              options: { cacheName: "html-navigations" },
            },
            {
              // Assets versionados (hash) da mesma origem podem usar cache.
              urlPattern: ({ url, request }: { url: URL; request: Request }) =>
                url.origin === self.location.origin &&
                /\/assets\/.+\.[a-f0-9]{8,}\./i.test(url.pathname) &&
                request.destination !== "document",
              handler: "CacheFirst",
              options: {
                cacheName: "static-assets",
                expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
          ],
        },
      }),
    ],
  },
});
