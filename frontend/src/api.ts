import type { Usuario } from "./types.js";

const TOKEN_KEY = "gt-token";
const USER_KEY = "gt-user";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const session = {
  get token(): string | null { return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY); },
  save(token: string, user: Usuario, remember: boolean): void {
    const store = remember ? localStorage : sessionStorage;
    localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY);
    store.setItem(TOKEN_KEY, token);
    store.setItem(USER_KEY, JSON.stringify(user));
  },
  get user(): Usuario | null {
    const raw = localStorage.getItem(USER_KEY) ?? sessionStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as Usuario) : null;
  },
  clear(): void {
    for (const s of [localStorage, sessionStorage]) { s.removeItem(TOKEN_KEY); s.removeItem(USER_KEY); }
  },
};

function errorText(body: unknown, fallback: string): string {
  const d = (body as { detail?: unknown })?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d) && d[0]?.msg) return String(d[0].msg).replace(/^Value error, /, "");
  return fallback;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (session.token) headers["Authorization"] = `Bearer ${session.token}`;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method: init.method ?? (init.body !== undefined ? "POST" : "GET"), headers, body: init.body !== undefined ? JSON.stringify(init.body) : undefined });
  } catch {
    throw new ApiError(0, "Não consegui falar com o servidor. Veja se ele está ligado (uvicorn rodando) e se a internet está funcionando.");
  }
  const data = await res.json().catch(() => null);
  if (res.status === 401 && !path.startsWith("/auth/")) {
    session.clear();
    location.href = "login.html";
    throw new ApiError(401, "Sessão expirada.");
  }
  if (!res.ok) throw new ApiError(res.status, errorText(data, "Algo deu errado. Tente novamente."));
  return data as T;
}
