import { env } from "@/shared/config/env";

/** O backend pode devolver /public/company<ID>/... sem domínio. */
export function resolveConversationMediaUrl(url: string, apiUrl: string = env.apiUrl): string {
  const path = /^\/public\/(company[1-9]\d*)\//.exec(url);
  if (!path || url.includes("\\")) return url;
  try {
    const api = new URL(apiUrl);
    if (api.protocol !== "https:" && api.protocol !== "http:") return url;
    const media = new URL(url, api.origin);
    if (media.origin !== api.origin || !media.pathname.startsWith(`/public/${path[1]}/`)) {
      return url;
    }
    return media.toString();
  } catch {
    return url;
  }
}
