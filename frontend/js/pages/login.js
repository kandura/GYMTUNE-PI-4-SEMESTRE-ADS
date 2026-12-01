import { api, session } from "../api.js";
import { icon } from "../icons.js";
import { applyTheme, getTheme } from "../theme.js";
import { $, toast } from "../ui.js";
applyTheme(getTheme());
if (session.token)
    location.replace("home.html");
const form = $("#login");
const err = $("#err");
const pass = $("#senha");
$("#eye").innerHTML = icon("eye");
$("#eye").addEventListener("click", () => {
    pass.type = pass.type === "password" ? "text" : "password";
    $("#eye").innerHTML = icon(pass.type === "password" ? "eye" : "eye-off");
});
$("#forgot").addEventListener("click", (e) => { e.preventDefault(); toast("Ainda não temos recuperar senha. Peça ajuda na recepção da academia ou crie uma conta nova."); });
$("#fill").addEventListener("click", () => { $("#email").value = "marina@gymtune.app"; pass.value = "senha12345"; });
form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.textContent = "";
    const btn = $("#go");
    btn.disabled = true;
    btn.textContent = "Entrando…";
    try {
        const r = await api("/auth/login", { body: { email: $("#email").value, senha: pass.value } });
        session.save(r.token, r.usuario, $("#remember").checked);
        const next = sessionStorage.getItem("gt-next");
        sessionStorage.removeItem("gt-next");
        location.href = next && /^[\w-]+\.html(\?.*)?$/.test(next) ? next : "home.html";
    }
    catch (x) {
        err.textContent = x.message;
        btn.disabled = false;
        btn.textContent = "Entrar";
    }
});
