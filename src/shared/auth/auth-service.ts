import type { QueryClient } from "@tanstack/react-query";
import {
  apiRequest,
  refreshAccessToken,
  setUnauthorizedHandler,
  withSessionTransition,
} from "@/shared/api/client";
import { endpoints } from "@/shared/config/endpoints";
import { ApiError } from "@/shared/api/errors";
import { socketClient } from "@/shared/socket/socket-client";
import { clearSession, sessionStore, setSessionUser } from "./session-store";
import { tokenStore } from "./token-store";
import type { AuthenticatedUser, LoginResponse } from "./types";
import { normalizeUser } from "./normalize-user";

const USER_KEY = "chatbotflex.user";

function saveUser(user: AuthenticatedUser) {
  try {
    window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Sem storage: segue só em memória.
  }
}

function forgetUser() {
  try {
    window.localStorage.removeItem(USER_KEY);
  } catch {
    // Ignora falhas de storage.
  }
}

setUnauthorizedHandler(() => {
  tokenStore.clear();
  forgetUser();
  socketClient.disconnect();
  clearSession();
});

export async function fetchMe(signal?: AbortSignal): Promise<AuthenticatedUser> {
  const raw = await apiRequest<unknown>(endpoints.auth.me, { signal });
  return normalizeUser(raw);
}

export async function login(email: string, password: string) {
  const res = await apiRequest<LoginResponse>(endpoints.auth.login, {
    method: "POST",
    body: { email, password },
    anonymous: true,
    skipRefresh: true,
  });
  const token = res.accessToken ?? res.token;
  if (!token) throw new Error("Token ausente na resposta de login");
  tokenStore.set(token);
  const user = normalizeUser(res.user);
  saveUser(user);
  setSessionUser(user);
  socketClient.connect();
  return user;
}

let bootstrapPromise: Promise<boolean> | null = null;

/**
 * Restaura a sessão após recarregar a página (refresh via cookie HttpOnly + /auth/me).
 * Resolve true/false; lança ApiError("network"|"server") se o backend estiver indisponível.
 */
export function ensureSession(): Promise<boolean> {
  const current = sessionStore.get();
  if (current.status === "authenticated") return Promise.resolve(true);
  if (!bootstrapPromise) {
    sessionStore.set({ status: "loading", user: null });
    bootstrapPromise = (async () => {
      try {
        // Se já existe token guardado (fallback de storage), tenta direto;
        // um 401 em fetchMe aciona o refresh via cookie automaticamente.
        if (!tokenStore.get()) {
          const renewed = await refreshAccessToken();
          if (!renewed) {
            clearSession();
            return false;
          }
        }
        // A identidade vigente vem do servidor, nunca de preferências locais.
        const user = await fetchMe();
        setSessionUser(user);
        socketClient.connect();
        return true;
      } catch (error) {
        clearSession();
        throw error;
      } finally {
        bootstrapPromise = null;
      }
    })();
  }
  return bootstrapPromise;
}

export async function logout(queryClient: QueryClient) {
  await queryClient.cancelQueries();
  try {
    await apiRequest(endpoints.auth.logout, { method: "DELETE", skipRefresh: true });
  } catch {
    // O estado local é limpo mesmo se o backend falhar.
  }
  socketClient.disconnect();
  tokenStore.clear();
  forgetUser();
  clearSession();
  queryClient.clear();
}

export function requestPasswordReset(email: string) {
  return apiRequest<void>(endpoints.auth.forgotPassword, {
    method: "POST",
    body: { email },
    anonymous: true,
    skipRefresh: true,
  });
}

export function resetPassword(token: string, password: string) {
  return apiRequest<void>(endpoints.auth.resetPassword, {
    method: "POST",
    body: { token, password },
    anonymous: true,
    skipRefresh: true,
  });
}

// Apaga a chave antiga; nenhuma credencial é restaurada no navegador.
try {
  window.sessionStorage.removeItem("chatbotflex.platformSession");
} catch {
  /* SSR / storage bloqueado */
}

export async function enterCompany(companyId: string) {
  if (!(await refreshAccessToken())) throw new ApiError("unauthorized", 401);
  await withSessionTransition(async () => {
    const res = await apiRequest<LoginResponse>(endpoints.auth.enterCompany(companyId), {
      method: "POST",
      skipRefresh: true,
    });
    const user = normalizeUser(res.user);
    if (user.role !== "company_admin" || !user.impersonated || user.companyId !== companyId) {
      throw new Error("Resposta inválida para acesso à empresa");
    }
    applyDelegatedSession(res);
  });
}

export async function exitCompany() {
  if (!(await refreshAccessToken())) throw new ApiError("unauthorized", 401);
  await withSessionTransition(async () => {
    const res = await apiRequest<LoginResponse>(endpoints.auth.exitCompany, {
      method: "POST",
      skipRefresh: true,
    });
    const user = normalizeUser(res.user);
    if (user.role !== "superadmin" || user.impersonated) {
      throw new Error("Resposta não restaurou a sessão da plataforma");
    }
    applyDelegatedSession(res);
  });
}

// Alias para chamadas existentes. A restauração continua exclusivamente no servidor.
export const restorePlatformSession = exitCompany;

function applyDelegatedSession(res: LoginResponse) {
  const token = res.accessToken ?? res.token;
  if (!token) throw new Error("Token ausente na resposta");
  socketClient.disconnect();
  tokenStore.set(token);
  const user = normalizeUser(res.user);
  saveUser(user);
  setSessionUser(user);
  socketClient.connect();
}
