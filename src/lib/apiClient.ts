import { storage, STORAGE_KEYS } from "./storage";

const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:4000/api";
const TOKEN_STORAGE_KEY = "ga_hrms_token";

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage errors
  }
}

export function clearAuthToken(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export class ApiClientError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers);

  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/login")) {
      clearAuthToken();
      storage.clearSessionData();
      storage.remove(STORAGE_KEYS.USER);
    }
    const message = payload?.message || `Request failed with status ${response.status}`;
    throw new ApiClientError(response.status, message);
  }

  return (payload?.data !== undefined ? payload.data : payload) as T;
}

