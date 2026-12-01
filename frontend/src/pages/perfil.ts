import { api } from "../api.js";
import { icon } from "../icons.js";
import { mountShell } from "../layout.js";
import type { Perfil } from "../types.js";
import { $, avatar, esc, fmtInt, toast, when } from "../ui.js";

const { main } = await mountShell("perfil");
const p = await api<Perfil>("/perfil").catch((e: Error) => { toast(e.message, "err"); return null; });
if (p) {
  const u = p.usuario;
  const desde = new Date(u.desde).toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(". de ", "/").replace(" de ", "/");
  const label = (a: Perfil["atividade"][number]) => a.origem === "musica" ? `Treino finalizado · ${a.minutos} min de música` : a.origem === "checkin" ? "Check-in na academia" : "Bônus";
  main.innerHTML = `
    <header class="profile-head">${avatar(u.iniciais, u.cor, "s64", true)}<div class="grow"><div class="between"><h1 class="display h28">${esc(u.nome)}</h1>
      <button class="btn sm" id="edit">Editar perfil</button></div><p class="muted">${esc(u.academia)} · na plataforma desde ${esc(desde)}</p></div></header>
    <div class="stats">
      <div class="card stat"><span class="muted small">pontos totais</span><b class="display h28">${fmtInt(p.pontos_totais)}</b></div>
      <div class="card stat"><span class="muted small">treinos no mês</span><b class="display h28">${p.treinos_mes}</b></div>
      <div class="card stat"><span class="muted small">sequência atual</span><b class="display h28 accent">${p.sequencia} ${p.sequencia === 1 ? "dia" : "dias"}</b></div>
      <div class="card stat"><span class="muted small">min. de música</span><b class="display h28">${fmtInt(p.minutos_musica)}</b></div></div>
    <div class="grid-2 prof">
      <section class="card"><h2 class="display h20">Atividade recente</h2><div class="act">${p.atividade.map((a) => `<div class="between"><span class="act-l">${icon(a.origem === "musica" ? "eq" : "pin", a.origem === "musica" ? "accent" : "success")}<span>${esc(label(a))}<small class="muted"> · ${esc(when(a.quando))}</small></span></span><b class="muted small">+${a.qtd} pts</b></div>`).join("") || `<p class="muted">Sem atividade ainda.</p>`}</div>
        <a class="link-btn" href="historico.html" style="display:inline-block;margin-top:12px">Ver histórico completo →</a></section>
      <section class="card"><h2 class="display h20">Meus grupos</h2><div class="mg">${p.grupos.map((g) => `<a class="between mg-i" href="grupos.html?id=${g.id}"><span class="mg-l"><i class="dot-c" style="background:${esc(g.cor)}"></i>${esc(g.nome)}</span><span class="muted small">${g.posicao ? `${g.posicao}º lugar` : "sem desafio"}</span></a>`).join("")}</div>
        <a class="btn block" href="criar-grupo.html" style="margin-top:16px;color:var(--accent)">Criar novo grupo</a></section></div>`;
  $("#edit").addEventListener("click", () => toast("Ainda não dá pra editar o perfil. Isso vem na próxima versão!"));
}
