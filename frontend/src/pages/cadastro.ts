import { api, session } from "../api.js";
import { icon } from "../icons.js";
import { applyTheme, getTheme } from "../theme.js";
import type { Usuario } from "../types.js";
import { $ } from "../ui.js";

applyTheme(getTheme());
const pass = $("#senha") as HTMLInputElement;
const cpf = $("#cpf") as HTMLInputElement;
$("#eye").innerHTML = icon("eye");
$("#eye").addEventListener("click", () => { pass.type = pass.type === "password" ? "text" : "password"; $("#eye").innerHTML = icon(pass.type === "password" ? "eye" : "eye-off"); });
cpf.addEventListener("input", () => {
  const d = cpf.value.replace(/\D/g, "").slice(0, 11);
  cpf.value = d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
});

($("#signup") as HTMLFormElement).addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = $("#err"); err.textContent = "";
  const v = (id: string) => ($(`#${id}`) as HTMLInputElement).value.trim();
  if (v("nome").split(/\s+/).length < 2) { err.textContent = "Coloque seu nome e sobrenome, por favor."; return; }
  if (pass.value.length < 8) { err.textContent = "Sua senha precisa ter pelo menos 8 caracteres."; return; }
  if (!($("#lgpd") as HTMLInputElement).checked) { err.textContent = "Marque a caixinha dos Termos pra continuar."; return; }
  const btn = $("#go") as HTMLButtonElement;
  btn.disabled = true; btn.textContent = "Criando conta…";
  try {
    const r = await api<{ token: string; usuario: Usuario }>("/auth/register", { body: { nome: v("nome"), email: v("email"), cpf: v("cpf"), senha: pass.value, endereco: v("endereco"), lgpd: true } });
    session.save(r.token, r.usuario, true);
    location.href = "home.html";
  } catch (x) { err.textContent = (x as Error).message; btn.disabled = false; btn.textContent = "Criar conta"; }
});
