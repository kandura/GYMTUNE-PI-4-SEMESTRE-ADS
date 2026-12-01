import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import type { Usuario } from "./types";

const K_TOKEN = "gt-token";
const K_USER = "gt-user";
const K_SERVER = "gt-servidor";

/** Endereço padrão: no emulador Android o PC é 10.0.2.2; no resto, localhost. */
export const SERVIDOR_PADRAO = Platform.OS === "android" ? "http://10.0.2.2:8000" : "http://localhost:8000";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// Guardamos tudo em memória pra ser rápido, e no AsyncStorage pra sobreviver ao fechar o app.
const estado = { token: null as string | null, user: null as Usuario | null, servidor: SERVIDOR_PADRAO };
let aoExpirar: (() => void) | null = null;

export const sessao = {
  get token() { return estado.token; },
  get user() { return estado.user; },
  get servidor() { return estado.servidor; },
  onExpire(fn: (() => void) | null) { aoExpirar = fn; },
  async carregar(): Promise<void> {
    const [t, u, s] = await Promise.all([AsyncStorage.getItem(K_TOKEN), AsyncStorage.getItem(K_USER), AsyncStorage.getItem(K_SERVER)]);
    estado.token = t;
    estado.user = u ? (JSON.parse(u) as Usuario) : null;
    estado.servidor = s || SERVIDOR_PADRAO;
  },
  async salvar(token: string, user: Usuario): Promise<void> {
    estado.token = token; estado.user = user;
    await AsyncStorage.multiSet([[K_TOKEN, token], [K_USER, JSON.stringify(user)]]);
  },
  async sair(): Promise<void> {
    estado.token = null; estado.user = null;
    await AsyncStorage.multiRemove([K_TOKEN, K_USER]);
  },
  async trocarServidor(url: string): Promise<void> {
    estado.servidor = limparEndereco(url);
    await AsyncStorage.setItem(K_SERVER, estado.servidor);
  },
};

/** Aceita "192.168.0.10:8000" e completa pra "http://192.168.0.10:8000". */
export function limparEndereco(txt: string): string {
  let v = txt.trim().replace(/\/+$/, "");
  if (!v) return SERVIDOR_PADRAO;
  if (!/^https?:\/\//i.test(v)) v = `http://${v}`;
  return v;
}

function textoErro(corpo: unknown, padrao: string): string {
  const d = (corpo as { detail?: unknown } | null)?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d) && d[0]?.msg) return String(d[0].msg).replace(/^Value error, /, "");
  return padrao;
}

export async function api<T>(caminho: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (estado.token) headers["Authorization"] = `Bearer ${estado.token}`;
  let res: Response;
  try {
    res = await fetch(`${estado.servidor}/api${caminho}`, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, `Não consegui falar com o servidor (${estado.servidor}). Veja se o servidor está ligado no PC, se o celular está no mesmo Wi-Fi e se o endereço está certo (toque em “Mudar endereço do servidor” na tela de entrada).`);
  }
  const dados = await res.json().catch(() => null);
  if (res.status === 401 && !caminho.startsWith("/auth/")) {
    await sessao.sair();
    aoExpirar?.();
    throw new ApiError(401, "Sua sessão expirou. Entre de novo.");
  }
  if (!res.ok) throw new ApiError(res.status, textoErro(dados, "Algo deu errado. Tente de novo."));
  return dados as T;
}

/** Endereço do áudio de um rádio (o servidor só libera se você estiver conectado nele). */
export function urlAudio(radioId: number): string {
  return `${estado.servidor}/api/radios/${radioId}/audio?t=${encodeURIComponent(estado.token ?? "")}`;
}
