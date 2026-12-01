import { api } from "../api.js";
import { icon } from "../icons.js";
import { mountShell, pageHead } from "../layout.js";
import type { Criterio, Grupo } from "../types.js";
import { $, askText, avatar, avatarStack, esc, fmtInt, toast } from "../ui.js";

const { main } = await mountShell("grupos");
let grupos: Grupo[] = [];
let sel = Number(new URLSearchParams(location.search).get("id")) || 0;

main.innerHTML = `${pageHead("Meus grupos", "", `<button class="btn" id="join">Entrar com código</button><a class="btn primary" href="criar-grupo.html">+ Criar novo grupo</a>`)}
  <div class="gcards" id="cards"></div>
  <div class="grid-2 gdetail"><section class="card" id="cal"></section><section class="card" id="grank"></section></div>`;

function metric(g: Grupo): string {
  const d = g.desafio, p = d?.minha_posicao;
  if (!d || !p) return "";
  const v = d.criterio === "pontos" ? `${fmtInt(p.pontos)} pts` : d.criterio === "minutos" ? `${fmtInt(p.minutos)} min` : `${p.checkins} check-ins`;
  return `${p.posicao}º lugar · ${v}`;
}

function cards(): void {
  $("#cards").innerHTML = grupos.map((g) => {
    const d = g.desafio;
    return `<article class="card gcard${g.id === sel ? " sel" : ""}" data-id="${g.id}" tabindex="0" role="button" aria-label="Abrir ${esc(g.nome)}">
      <div class="between">${avatarStack(g.membros, "s32")}<span class="role ${g.papel === "admin" ? "admin" : ""}">${g.papel === "admin" ? "Admin" : "Membro"}</span></div>
      <h3 class="display h22">${esc(g.nome)}</h3><p class="muted small">${g.qtd_membros}/5 membros</p>
      ${d ? `<div class="card inset sm"><b class="small">${esc(d.titulo)}</b><span class="muted small">Dia ${d.dia} de ${d.dias}</span><div class="progress thin"><i style="width:${(d.dia / d.dias) * 100}%"></i></div><span class="muted small">Vence: ${esc(d.criterio_label)}</span></div>
        <div class="between"><div><span class="muted small">Sua posição</span><br/><b class="${g.id === sel ? "accent" : ""}">${metric(g)}</b></div>${g.id === sel ? "" : `<span class="open accent small">Abrir →</span>`}</div>`
      : `<div class="card inset sm"><b class="small">Sem desafio ativo</b><span class="muted small">${g.papel === "admin" ? "Crie um desafio abaixo." : "Quem criou o grupo ainda não começou um desafio."}</span></div>`}</article>`;
  }).join("") + `<a class="gcard create" href="criar-grupo.html"><span class="plus">+</span><b>Criar novo grupo</b><span class="muted small">De 3 a 5 pessoas. Chame os amigos pelo link ou pelo código.</span></a>`;
  document.querySelectorAll<HTMLElement>(".gcard[data-id]").forEach((c) => {
    const open = () => { sel = Number(c.dataset.id); history.replaceState(null, "", `?id=${sel}`); cards(); void detail(); };
    c.addEventListener("click", open); c.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
  });
}

async function detail(): Promise<void> {
  if (!sel) { $("#cal").innerHTML = `<p class="muted">Você ainda não está em nenhum grupo. Crie um ou entre com o código de um amigo!</p>`; $("#grank").innerHTML = ""; return; }
  const g = await api<Grupo>(`/grupos/${sel}`);
  const d = g.desafio;
  $("#cal").innerHTML = d ? `<p class="eyebrow-label accent">${esc(g.nome)} · ${esc(d.titulo)}</p>
    <div class="between" style="margin:2px 0 14px"><h2 class="display h22">Seus check-ins, dia por dia</h2><b class="display h20">Dia <span class="accent">${d.dia}</span> de ${d.dias}</b></div>
    <div class="progress thin" style="margin-bottom:18px"><i style="width:${(d.dia / d.dias) * 100}%"></i></div>
    <div class="days">${(g.calendario ?? []).map((c) => `<span class="day ${c.status}${c.hoje ? " today" : ""}" title="Dia ${c.n}: ${{ checkin: "check-in feito", faltou: "faltou", hoje: "hoje", seguir: "a seguir" }[c.status]}">${c.n}</span>`).join("")}</div>
    <div class="legend"><span><i class="lg checkin"></i>Check-in</span><span><i class="lg faltou"></i>Faltou</span><span><i class="lg hoje"></i>Hoje</span><span><i class="lg seguir"></i>A seguir</span></div>`
    : `<p class="eyebrow-label accent">${esc(g.nome)}</p><h2 class="display h22" style="margin:2px 0 8px">Sem desafio ativo</h2>
       <p class="muted" style="margin-bottom:18px">${g.qtd_membros < 3 ? "Pra começar um desafio, o grupo precisa de pelo menos 3 pessoas." : "Que tal criar o primeiro desafio do grupo?"}</p>`;
  const crit = d?.criterio as Criterio | undefined;
  $("#grank").innerHTML = `<div class="between"><h2 class="display h22">Ranking do grupo</h2><button class="link-btn" id="invite">+ Convidar membro</button></div>
    ${d ? `<div class="trow thead g"><span>MEMBRO</span><span class="r">CHECK-INS</span><span class="r">PONTOS</span></div>${d.ranking.map((m) => {
      const me = m.usuario_id === (JSON.parse(localStorage.getItem("gt-user") ?? sessionStorage.getItem("gt-user") ?? "{}") as { id?: number }).id;
      return `<div class="rrow g${me ? " self" : ""}"><span class="pos display ${m.posicao === 1 || me ? "accent" : "muted"}">${m.posicao}</span>${avatar(m.iniciais, m.cor, "s32", me)}
        <b class="who">${me ? "Você" : esc(m.nome)}</b><span class="r${crit === "checkins" ? " b" : ""}">${m.checkins}</span><span class="r display${me ? " accent" : ""}">${fmtInt(m.pontos)}</span></div>`;
    }).join("")}` : `<div class="members">${g.membros.map((m) => `<span class="rrow">${avatar(m.iniciais, m.cor, "s32")}<b class="who">${esc(m.nome)}</b></span>`).join("")}</div>`}
    <div class="code-line muted small">Código do grupo: <b class="mono">${esc(g.codigo)}</b></div>
    ${g.papel === "admin" ? `<button class="btn block" id="newch" style="margin-top:auto">Criar novo desafio</button>` : ""}`;
  document.querySelector("#invite")?.addEventListener("click", async () => {
    await navigator.clipboard?.writeText(g.codigo).catch(() => undefined);
    toast(`Código ${g.codigo} copiado! Mande pros seus amigos.`, "ok");
  });
  document.querySelector("#newch")?.addEventListener("click", () => challengeDialog(g));
}

function challengeDialog(g: Grupo): void {
  const dlg = document.createElement("dialog");
  dlg.innerHTML = `<form method="dialog" id="cf"><h3>Novo desafio</h3><p class="muted small" style="margin-bottom:14px">${esc(g.nome)} · só pode ter um desafio de cada tipo ao mesmo tempo.</p>
    <div class="field"><label>Quem vence?</label><div class="seg" id="crit"><button type="button" aria-pressed="true" data-v="checkins">Check-ins</button><button type="button" aria-pressed="false" data-v="pontos">Pontos</button><button type="button" aria-pressed="false" data-v="minutos">Minutos</button></div></div>
    <div class="field" style="margin-top:14px"><label>Quantos dias?</label><div class="input"><input id="dias" type="number" min="1" max="365" value="40" /></div></div>
    <p class="form-error" id="err"></p><div class="row"><button class="btn sm" value="cancel" formnovalidate>Cancelar</button><button class="btn sm primary" id="ok" value="ok">Criar desafio</button></div></form>`;
  document.body.appendChild(dlg);
  let v: Criterio = "checkins";
  dlg.querySelectorAll<HTMLButtonElement>("#crit button").forEach((b) => b.addEventListener("click", () => { v = b.dataset.v as Criterio; dlg.querySelectorAll("#crit button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));
  dlg.querySelector("#ok")!.addEventListener("click", async (e) => {
    e.preventDefault();
    try {
      await api(`/grupos/${g.id}/desafios`, { body: { criterio: v, dias: Number((dlg.querySelector("#dias") as HTMLInputElement).value) } });
      dlg.close(); dlg.remove(); toast("Desafio criado! Bora competir 🔥", "ok"); await load();
    } catch (err) { (dlg.querySelector("#err") as HTMLElement).textContent = (err as Error).message; }
  });
  dlg.addEventListener("close", () => dlg.remove());
  dlg.showModal();
}

async function load(): Promise<void> {
  const r = await api<{ grupos: Grupo[]; desafios_ativos: number }>("/grupos");
  grupos = r.grupos;
  if (!grupos.some((g) => g.id === sel)) sel = grupos[0]?.id ?? 0;
  document.querySelector(".page-head p")!.textContent = `Você participa de ${grupos.length} ${grupos.length === 1 ? "grupo" : "grupos"} · ${r.desafios_ativos} ${r.desafios_ativos === 1 ? "desafio ativo" : "desafios ativos"}`;
  cards(); await detail();
}

$("#join").addEventListener("click", async () => {
  const code = await askText("Entrar em um grupo", "Digite o código que seu amigo te mandou.", "SQUAD-4F7A", "Entrar");
  if (!code) return;
  try { const g = await api<Grupo>("/grupos/entrar", { body: { codigo: code } }); sel = g.id; toast(`Você entrou em ${g.nome}!`, "ok"); await load(); }
  catch (e) { toast((e as Error).message, "err"); }
});

await load().catch((e: Error) => toast(e.message, "err"));
const invited = new URLSearchParams(location.search).get("codigo");
if (invited) {
  history.replaceState(null, "", "grupos.html");
  try { const g = await api<Grupo>("/grupos/entrar", { body: { codigo: invited } }); sel = g.id; toast(`Você entrou em ${g.nome}!`, "ok"); await load(); }
  catch (e) { toast((e as Error).message, "err"); }
}
