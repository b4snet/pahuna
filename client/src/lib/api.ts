import type { AuthResponse } from "@pahuna/shared";
import { useAuthStore } from "./auth-store";

const API_BASE = "/api/v1";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface ErrorEnvelope {
  error?: { code?: string; message?: string; details?: unknown };
}

/** Access-token error codes after which a refresh is worth trying. */
const REFRESHABLE_CODES = new Set([
  "UNAUTHORIZED",
  "SESSION_REVOKED",
  "SESSION_EXPIRED",
  "SESSION_NOT_FOUND",
]);

let refreshPromise: Promise<boolean> | null = null;

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  const body = (await res.json().catch(() => null)) as (T & ErrorEnvelope) | null;

  if (!res.ok) {
    const error = body?.error;
    throw new ApiError(
      res.status,
      error?.code ?? "UNKNOWN",
      error?.message ?? "Request failed",
      error?.details,
    );
  }

  return body as T;
}

function authHeaders(): Record<string, string> {
  const token = useAuthStore.getState().accessToken;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function headersWith(init?: RequestInit): Record<string, string> {
  const hasContentType = init?.headers && !Array.isArray(init.headers);
  return {
    ...(hasContentType ? (init!.headers as Record<string, string>) : { "Content-Type": "application/json" }),
    ...authHeaders(),
  };
}

/**
 * Attempt a single refresh, shared across concurrent requests. Returns true
 * when a fresh access token is now available.
 */
async function tryRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const state = useAuthStore.getState();
      if (!state.refreshToken) return false;
      try {
        const response = await request<AuthResponse>("/auth/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken: state.refreshToken }),
        });
        useAuthStore.getState().setAuth(response);
        return true;
      } catch {
        useAuthStore.getState().clear();
        window.location.assign("/login");
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const attempted = { current: false };

  const run = (): Promise<T> =>
    request<T>(path, {
      ...init,
      headers: headersWith(init),
    }).catch(async (error: unknown) => {
      if (!(error instanceof ApiError)) throw error;
      if (attempted.current) throw error;
      if (init?.signal?.aborted) throw error;

      const hadToken = Boolean(useAuthStore.getState().accessToken);
      if (!hadToken || !REFRESHABLE_CODES.has(error.code)) throw error;

      attempted.current = true;
      const refreshed = await tryRefresh();
      if (!refreshed) throw error;
      return run();
    });

  return run();
}
