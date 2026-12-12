import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it.each([
  ["preview.notasflexcloud.com.br", "https://qa-api.notasflexcloud.com.br"],
  ["chatbotflex.com.br", "https://api.notasflex.com.br"],
  ["www.chatbotflex.com.br", "https://api.notasflex.com.br"],
  ["preview.example.org", "https://preview.example.org"],
])("seleciona a API e o socket em %s", async (hostname, expected) => {
  vi.stubEnv("VITE_API_URL", "runtime");
  vi.stubEnv("VITE_SOCKET_URL", "runtime");
  vi.stubGlobal("window", { location: { hostname, origin: "https://" + hostname } });
  const { env } = await import("../shared/config/env");
  expect(env.apiUrl + "/auth/login").toBe(expected + "/auth/login");
  expect(env.socketUrl).toBe(expected);
});
