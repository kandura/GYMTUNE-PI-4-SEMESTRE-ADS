import { api, session } from "./api.js";
import { icon, logo } from "./icons.js";
import { applyTheme, getTheme, setTheme } from "./theme.js";
import { initPlayer } from "./player.js";
import { $, avatar, esc } from "./ui.js";
const NAV = [
    { page: "home", href: "home.html", label: "Início", icon: "home" },
    { page: "ranking", href: "ranking.html", label: "Ranking", icon: "trophy" },
    { page: "radios", href: "radios.html", label: "Rádios", icon: "radio" },
    { page: "grupos", href: "grupos.html", label: "Meus grupos", icon: "users" },
    { page: "historico", href: "historico.html", label: "Histórico", icon: "history" },
    { page: "perfil", href: "perfil.html", label: "Perfil", icon: "user" },
    { page: "ajuda", href: "ajuda.html", label: "Ajuda", icon: "help" },
];
/** Exige login, monta a barra lateral e devolve o container principal. */
export async function mountShell(active) {
    applyTheme(getTheme());
    if (!session.token) {
        sessionStorage.setItem("gt-next", location.pathname.split("/").pop() + location.search);
        location.replace("login.html");
        throw new Error("sem login");
    }
    const user = session.user ?? (await api("/me"));
    const app = $("#app");
    app.innerHTML = `
    <div class="shell">
      <aside class="sidebar">
        ${logo(true)}
        <nav aria-label="Principal" style="display:contents">
          ${NAV.map((n) => `<a class="nav-item" href="${n.href}" ${n.page === active ? 'aria-current="page"' : ""}>${icon(n.icon)}<span>${n.label}</span></a>`).join("")}
        </nav>
        <div class="spacer"></div>
        <div class="theme"><span class="eyebrow-label">Tema</span>
          <div class="theme-toggle" role="group" aria-label="Tema">
            <button type="button" data-theme="light" aria-label="Tema claro">${icon("sun")}</button>
            <button type="button" data-theme="dark" aria-label="Tema escuro">${icon("moon")}</button>
          </div>
        </div>
        <div class="usercard">${avatar(user.iniciais, user.cor, "s36")}<div><b>${esc(user.primeiro_nome)}</b><small>${esc(user.academia ?? "")}</small></div>
          <button type="button" id="logout" title="Sair" aria-label="Sair">${icon("logout")}</button></div>
      </aside>
      <main class="main" id="main"></main>
    </div>`;
    const sync = () => $("[data-theme]", app).parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.theme === getTheme())));
    app.querySelectorAll(".theme-toggle button").forEach((b) => b.addEventListener("click", () => { setTheme(b.dataset.theme); sync(); }));
    sync();
    $("#logout", app).addEventListener("click", () => { session.clear(); location.href = "login.html"; });
    void initPlayer();
    return { main: $("#main", app), user };
}
export function pageHead(title, sub, actions = "") {
    return `<header class="page-head"><div><h1>${title}</h1><p>${sub}</p></div>${actions ? `<div class="actions">${actions}</div>` : ""}</header>`;
}
