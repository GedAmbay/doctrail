import { invoke } from "@tauri-apps/api/core";
import { createUser } from "@/services/admin";
import { isTauriRuntime } from "@/services/tauri";
import type { UserRecord } from "@/types/admin";

const SESSION_KEY = "doctrail:auth-session";
const REMEMBER_KEY = "doctrail:auth-remember";

export async function hasAnyUsers(): Promise<boolean> {
  if (!isTauriRuntime()) {
    return true;
  }
  return invoke<boolean>("has_any_users");
}

export async function loginUser(
  username: string,
  password: string
): Promise<UserRecord> {
  const trimmedUsername = username.trim();
  if (!trimmedUsername || !password) {
    throw new Error("Please enter both your username and password.");
  }

  if (!isTauriRuntime()) {
    // Browser preview fallback (no SQLite backend available)
    if (password.length < 4) {
      throw new Error("Invalid username or password.");
    }
    const now = new Date().toISOString();
    return {
      id: "preview-admin",
      username: trimmedUsername,
      fullName: trimmedUsername,
      role: "admin",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
  }

  return invoke<UserRecord>("login_user", {
    username: trimmedUsername,
    password,
  });
}

export async function setupInitialAdmin(input: {
  username: string;
  password: string;
}): Promise<UserRecord> {
  const cleanedUsername = input.username.trim();
  if (!isTauriRuntime()) {
    const now = new Date().toISOString();
    return {
      id: "preview-admin",
      username: cleanedUsername,
      fullName: cleanedUsername,
      role: "admin",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
  }

  return createUser({
    username: cleanedUsername,
    fullName: cleanedUsername,
    role: "admin",
    password: input.password,
    actor: "Initial Setup",
  });
}

function parseStoredUser(raw: string | null): UserRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<UserRecord>;
    if (
      typeof parsed.id === "string" &&
      typeof parsed.username === "string" &&
      typeof parsed.fullName === "string" &&
      (parsed.role === "admin" || parsed.role === "employee")
    ) {
      return parsed as UserRecord;
    }
  } catch {
    // Ignore malformed storage
  }
  return null;
}

export function loadPersistedSession(): UserRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const fromSession = parseStoredUser(
      window.sessionStorage.getItem(SESSION_KEY)
    );
    if (fromSession) return fromSession;

    const fromLocal = parseStoredUser(
      window.localStorage.getItem(REMEMBER_KEY)
    );
    if (fromLocal) return fromLocal;
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function persistSession(user: UserRecord, remember: boolean): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(user);
    window.sessionStorage.setItem(SESSION_KEY, serialized);
    if (remember) {
      window.localStorage.setItem(REMEMBER_KEY, serialized);
    } else {
      window.localStorage.removeItem(REMEMBER_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
    window.localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // Ignore storage errors
  }
}
