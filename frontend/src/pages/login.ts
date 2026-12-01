import { api, session } from "../api.js";
import { icon } from "../icons.js";
import { applyTheme, getTheme } from "../theme.js";
import type { Usuario } from "../types.js";
import { $, toast } from "../ui.js";

applyTheme(getTheme());
if (session.token) location.replace("home.html");

const form = $("#login") as HTMLFormElement;
const err = $("#err");
const pass = $("#senha") as HTMLInputElement;
$("#eye").innerHTML = icon("eye");
$("#eye").addEventListener("click", () => {
  pass.type = pass.type === "password" ? "text" : "password";
  $("#eye").innerHTML = icon(pass.type === "password" ? "eye" : "eye-off");
});
$("#forgot").addEventListener("click", (e) => { e.preventDefault(); toast("Ainda não temos recuperar senha. Peça ajuda na recepção da academia ou crie uma conta nova."); });
$("#fill").addEventListener("click", () => { ($("#email") as HTMLInputElement).value = "marina@gymtune.app"; pass.value = "senha12345"; });

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  err.textContent = "";
  const btn = $("#go") as HTMLButtonElement;
  btn.disabled = true; btn.textContent = "Entrando…";
  try {
    const r = await api<{ token: string; usuario: Usuario }>("/auth/login", { body: { email: ($("#email") as HTMLInputElement).value, senha: pass.value } });
    session.save(r.token, r.usuario, ($("#remember") as HTMLInputElement).checked);
    const next = sessionStorage.getItem("gt-next"); sessionStorage.removeItem("gt-next");
    location.href = next && /^[\w-]+\.html(\?.*)?$/.test(next) ? next : "home.html";
  } catch (x) {
    err.textContent = (x as Error).message;
    btn.disabled = false; btn.textContent = "Entrar";
  }
});
