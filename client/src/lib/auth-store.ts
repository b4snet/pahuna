import { create } from "zustand";
import type { AuthResponse, AuthSessionUser } from "@pahuna/shared";

const STORAGE_KEY = "pahuna.auth.v1";

interface PersistedAuth {
  accessToken: string | null;
  refreshToken: string | null;
  session: AuthSessionUser | null;
}

function loadPersisted(): PersistedAuth {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { accessToken: null, refreshToken: null, session: null };
    const parsed = JSON.parse(raw) as PersistedAuth;
    if (!parsed.accessToken || !parsed.refreshToken || !parsed.session) {
      localStorage.removeItem(STORAGE_KEY);
      return { accessToken: null, refreshToken: null, session: null };
    }
    return parsed;
  } catch {
    return { accessToken: null, refreshToken: null, session: null };
  }
}

interface AuthStore extends PersistedAuth {
  setAuth: (response: AuthResponse) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  setSession: (session: AuthSessionUser) => void;
  clear: () => void;
}

const persisted = loadPersisted();

function persist(state: PersistedAuth) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable (private mode, quota) — keep in memory only.
  }
}

export const useAuthStore = create<AuthStore>((set) => ({
  ...persisted,
  setAuth: ({ accessToken, refreshToken, user }) => {
    const next = { accessToken, refreshToken, session: user };
    set(next);
    persist(next);
  },
  setTokens: (accessToken, refreshToken) => {
    set((state) => {
      const next = { accessToken, refreshToken, session: state.session };
      persist(next);
      return next;
    });
  },
  setSession: (session) => {
    set((state) => {
      const next = { accessToken: state.accessToken, refreshToken: state.refreshToken, session };
      persist(next);
      return next;
    });
  },
  clear: () => {
    const next = { accessToken: null, refreshToken: null, session: null };
    set(next);
    localStorage.removeItem(STORAGE_KEY);
  },
}));
