import { create } from 'zustand';

export const SESSION_STORAGE_KEY = 'nowda-admin-session';

export type AdminSession = {
  ADMIN_ID: string;
  LOGIN_AT: string;
  PREV_LOGIN_AT: string | null;
  PASSWORD: string;
};

function readStoredSession(): AdminSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminSession>;
    if (!parsed || typeof parsed.ADMIN_ID !== 'string' || typeof parsed.LOGIN_AT !== 'string') {
      return null;
    }
    return {
      ADMIN_ID: parsed.ADMIN_ID,
      LOGIN_AT: parsed.LOGIN_AT,
      PREV_LOGIN_AT: parsed.PREV_LOGIN_AT ?? null,
      PASSWORD: typeof parsed.PASSWORD === 'string' ? parsed.PASSWORD : '',
    };
  } catch {
    return null;
  }
}

function writeStoredSession(session: AdminSession | null): void {
  try {
    if (session) {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // sessionStorage unavailable
  }
}

type AuthStoreState = {
  session: AdminSession | null;
  setSession: (session: AdminSession) => void;
  clearSession: () => void;
};

export const useAuthStore = create<AuthStoreState>((set) => ({
  session: readStoredSession(),
  setSession: (session) => {
    writeStoredSession(session);
    set({ session });
  },
  clearSession: () => {
    writeStoredSession(null);
    set({ session: null });
  },
}));
