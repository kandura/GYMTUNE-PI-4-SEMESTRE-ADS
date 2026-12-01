const TOKEN_KEY = "gt-token";
const USER_KEY = "gt-user";
export class ApiError extends Error {
    status;
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
export const session = {
    get token() { return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY); },
    save(token, user, remember) {
        const store = remember ? localStorage : sessionStorage;
        localStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(TOKEN_KEY);
        store.setItem(TOKEN_KEY, token);
        store.setItem(USER_KEY, JSON.stringify(user));
    },
    get user() {
        const raw = localStorage.getItem(USER_KEY) ?? sessionStorage.getItem(USER_KEY);
        return raw ? JSON.parse(raw) : null;
    },
    clear() {
        for (const s of [localStorage, sessionStorage]) {
            s.removeItem(TOKEN_KEY);
            s.removeItem(USER_KEY);
        }
    },
};
function errorText(body, fallback) {
    const d = body?.detail;
    if (typeof d === "string")
        return d;
    if (Array.isArray(d) && d[0]?.msg)
        return String(d[0].msg).replace(/^Value error, /, "");
    return fallback;
}
export async function api(path, init = {}) {
    const headers = {};
    if (init.body !== undefined)
        headers["Content-Type"] = "application/json";
    if (session.token)
        headers["Authorization"] = `Bearer ${session.token}`;
    let res;
    try {
        res = await fetch(`/api${path}`, { method: init.method ?? (init.body !== undefined ? "POST" : "GET"), headers, body: init.body !== undefined ? JSON.stringify(init.body) : undefined });
    }
    catch {
        throw new ApiError(0, "Não consegui falar com o servidor. Veja se ele está ligado (uvicorn rodando) e se a internet está funcionando.");
    }
    const data = await res.json().catch(() => null);
    if (res.status === 401 && !path.startsWith("/auth/")) {
        session.clear();
        location.href = "login.html";
        throw new ApiError(401, "Sessão expirada.");
    }
    if (!res.ok)
        throw new ApiError(res.status, errorText(data, "Algo deu errado. Tente novamente."));
    return data;
}
