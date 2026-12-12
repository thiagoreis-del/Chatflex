/**
 * Única leitura de variáveis de ambiente do frontend.
 * Todas são PÚBLICAS (prefixo VITE_). Nunca adicione segredos aqui.
 * Os valores padrão espelham o `.env.example` para que o preview funcione sem `.env`.
 */

function trimSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function defaultApiUrl(): string {
  if (import.meta.env.VITE_API_URL === "runtime") {
    if (typeof window === "undefined") return "";
    const { hostname, origin } = window.location;
    if (hostname === "chatbotflex.com.br" || hostname === "www.chatbotflex.com.br") {
      return "https://api.notasflex.com.br";
    }
    const [service, ...labels] = hostname.split(".");
    const domain = labels.join(".");
    if (service === "preview" && domain === "notasflexcloud.com.br") {
      return `https://qa-api.${domain}`;
    }
    return origin;
  }
  return "https://api.notasflex.com.br";
}

export const env = {
  apiUrl: trimSlash(
    import.meta.env.VITE_API_URL === "runtime"
      ? defaultApiUrl()
      : (import.meta.env.VITE_API_URL ?? "https://api.notasflex.com.br"),
  ),
  socketUrl: trimSlash(
    import.meta.env.VITE_SOCKET_URL === "runtime"
      ? defaultApiUrl()
      : (import.meta.env.VITE_SOCKET_URL ?? "https://api.notasflex.com.br"),
  ),
  appName: import.meta.env.VITE_APP_NAME ?? "ChatbotFlex",
  appUrl: trimSlash(import.meta.env.VITE_APP_URL ?? "https://chatbotflex.com.br"),
  /** Mocks somente quando explicitamente "true". Nunca há fallback automático. */
  useMocks: import.meta.env.VITE_USE_MOCKS === "true",
} as const;
