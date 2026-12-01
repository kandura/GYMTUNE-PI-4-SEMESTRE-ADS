import { api } from "../api.js";
import { icon } from "../icons.js";
import { mountShell, pageHead } from "../layout.js";
import { syncPlayer } from "../player.js";
import type { CheckinHoje, Grupo, Periodo, RankingResp, Sessao } from "../types.js";
import { $, avatar, avatarStack, esc, fmtInt, mmss, toast } from "../ui.js";

const { main, user } = await mountShell("home");
let periodo: Periodo = "semana";
let sessao: Sessao | null = null;
let tick = 0;
let lastSync = Date.now();
let lastBlock = 0;

const hoje = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

main.innerHTML = `
  ${pageHead(`Bom treino, ${esc(user.primeiro_nome)}`, `${esc(cap(hoje))} · ${esc(user.academia ?? "")} — ${esc(user.unidade ?? "")}`,
    `<button class="icon-btn" aria-label="Notificações" id="bell">${icon("bell")}<span class="badge"></span></button>${avatar(user.iniciais, user.cor, "s44")}`)}
  <section class="card guide" id="guide" hidden>
    <div><b>Primeira vez por aqui? 👋</b>
      <ol><li>Vá em <b>Rádios</b> e conecte em um rádio da academia.</li><li>Treine ouvindo a música (+10 pts a cada 15 min).</li><li>Quando acabar, clique em <b>Finalizar treino</b>.</li></ol></div>
    <div class="acts"><a class="btn primary sm" href="radios.html">Ir pros rádios</a><a class="btn sm" href="ajuda.html">Tenho dúvidas</a><button class="btn sm" id="guide-x" type="button">Entendi, fechar</button></div>
  </section>
  <section class="card conn" id="conn" aria-live="polite"></section>
  <div class="grid-2">
    <section class="card session" id="session"></section>
    <div class="col">
      <section class="card" id="checkin"></section>
      <section class="card" id="week"></section>
    </div>
  </div>
  <div class="grid-2">
    <section class="card" id="rank"></section>
    <section class="card" id="group"></section>
  </div>`;

const guide = $("#guide");
if (!localStorage.getItem("gt-guia-fechado")) guide.hidden = false;
$("#guide-x").addEventListener("click", () => { localStorage.setItem("gt-guia-fechado", "1"); guide.hidden = true; });

function renderConn(): void {
  const el = $("#conn");
  if (sessao?.conectado) {
    const r = sessao.radio;
    const via = sessao.tipo_conexao === "bluetooth" ? "via Bluetooth" : "via Wi-Fi da academia";
    el.innerHTML = `<div class="conn-l"><span class="conn-ico">${icon("eq")}</span><div><b>Conectado no rádio ${esc(r.nome)}</b>
      <p class="muted">Estilo: ${esc(r.estilo)} · ${via} · música liberada</p></div></div>
      <div class="conn-r"><div><span class="eyebrow-label">Tocando agora</span><b>${esc(r.artista ?? "")} — ${esc(r.faixa ?? "")}</b></div><span class="pill ok"><span class="dot"></span>Online</span></div>`;
    el.classList.remove("off");
  } else {
    el.classList.add("off");
    el.innerHTML = `<div class="conn-l"><span class="conn-ico off">${icon("radio")}</span><div><b>Música bloqueada 🔒</b>
      <p class="muted">${sessao ? "A conexão caiu. Conecte no rádio de novo pra continuar." : "Conecte em um rádio da academia pra liberar a música."}</p></div></div>
      <a class="btn primary sm" href="radios.html">Conectar no rádio</a>`;
  }
}

function renderSession(): void {
  const el = $("#session");
  if (!sessao) {
    el.innerHTML = `<div class="card-h"><b>Seu treino</b><span class="pill off">Sem treino</span></div>
      <p class="muted" style="margin:18px 0 22px;max-width:46ch">Você ainda não começou a treinar. O treino começa sozinho quando você conecta em um rádio.</p>
      <a class="btn primary" href="radios.html" style="align-self:flex-start">Escolher um rádio</a>`;
    return;
  }
  const s = sessao;
  el.innerHTML = `<div class="card-h"><b>Seu treino</b><span class="pill ${s.conectado ? "live" : "warn"}"><span class="dot"></span>${s.conectado ? "Treinando" : "Pausada"}</span></div>
    <div class="timer"><span class="display big" id="t-now"></span><span class="display of">de 15:00</span></div>
    <p class="muted" id="t-left"></p>
    <div class="bar-wrap"><div class="progress"><i id="t-bar"></i></div></div>
    <div class="card-f"><div><b><span class="accent">+${s.pontos_por_bloco} pts</span> a cada 15 min</b>
      <p class="muted small" id="t-pend"></p></div>
      <button class="btn primary" id="finish">Finalizar treino</button></div>`;
  $("#finish").addEventListener("click", finish);
  paintTimer();
}

function paintTimer(): void {
  if (!sessao) return;
  const s = sessao;
  const extra = s.conectado ? (Date.now() - lastSync) / 1000 : 0;
  const total = s.segundos + extra;
  const blocos = Math.floor(total / s.bloco_segundos);
  const into = total - blocos * s.bloco_segundos;
  if (blocos > lastBlock) { toast(`Mais 15 minutos! +${s.pontos_por_bloco} pts guardados 🎉`, "ok"); lastBlock = blocos; }
  $("#t-now").textContent = mmss(into);
  $("#t-left").textContent = `Faltam ${mmss(s.bloco_segundos - into).replace(/^0/, "")} pra ganhar mais +${s.pontos_por_bloco} pts`;
  ($("#t-bar") as HTMLElement).style.width = `${(into / s.bloco_segundos) * 100}%`;
  $("#t-pend").textContent = `${blocos * s.pontos_por_bloco} pts guardados · você recebe quando clicar em Finalizar treino`;
}

async function finish(): Promise<void> {
  const btn = $("#finish") as HTMLButtonElement;
  btn.disabled = true;
  try {
    const r = await api<{ minutos: number; blocos: number; pontos: number }>("/sessao/finalizar", { method: "POST", body: {} });
    toast(r.pontos ? `Treino finalizado! Você ganhou +${r.pontos} pts 🎉` : "Treino finalizado! Como foi menos de 15 min, não deu ponto de música dessa vez. Na próxima!", r.pontos ? "ok" : "");
    await load();
  } catch (e) { toast((e as Error).message, "err"); btn.disabled = false; }
}

async function renderCheckin(): Promise<void> {
  const c = await api<CheckinHoje>("/checkin/hoje");
  $("#checkin").innerHTML = c.feito
    ? `<div class="ci-top"><span class="conn-ico s44">${icon("check")}</span><div><b>Check-in de hoje confirmado</b><p class="muted small">${esc(c.hora)} · ${esc(c.metodo)}</p></div></div>
       <div class="ci-bot"><span class="muted small">Sequência: ${c.sequencia} ${c.sequencia === 1 ? "dia" : "dias"}</span><b class="display success">+${c.pontos} pts</b></div>`
    : `<div class="ci-top"><span class="conn-ico s44 off">${icon("pin")}</span><div><b>Você ainda não fez o check-in de hoje</b><p class="muted small">Conecte em um rádio ou use o QR Code da recepção.</p></div></div>
       <a class="btn sm block" href="radios.html">Fazer check-in</a>`;
}

async function renderWeek(): Promise<void> {
  const w = await api<{ total: number; musica: number; checkin: number }>("/pontos/semana");
  $("#week").innerHTML = `<p class="muted small">Seus pontos na semana</p><p class="display huge">${fmtInt(w.total)} pts</p>
    <div class="split"><div class="card inset sm"><span class="muted small">Música</span><b>${fmtInt(w.musica)} pts</b></div>
    <div class="card inset sm"><span class="muted small">Check-ins</span><b>${fmtInt(w.checkin)} pts</b></div></div>`;
}

async function renderRank(): Promise<void> {
  const r = await api<RankingResp>(`/ranking?periodo=${periodo}`);
  let rows = r.linhas.slice(0, 4);
  const me = r.linhas.find((l) => l.voce);
  if (me && !rows.includes(me)) rows = [...r.linhas.slice(0, 3), me];
  $("#rank").innerHTML = `<div class="card-h"><div><h2 class="display h22">Ranking geral</h2><p class="muted small">${esc(user.academia ?? "")} · atualizado agora</p></div>
    <div class="tabs" role="tablist">${(["semana", "mes", "ano"] as Periodo[]).map((p) => `<button role="tab" data-p="${p}" aria-selected="${p === periodo}">${{ semana: "Semana", mes: "Mês", ano: "Ano" }[p]}</button>`).join("")}</div></div>
    <div class="rows">${rows.length ? rows.map((l) => `<div class="rrow${l.voce ? " self" : ""}"><span class="pos display ${l.posicao === 1 || l.voce ? "accent" : "muted"}">${l.posicao}</span>
      ${avatar(l.iniciais ?? "?", l.cor ?? "#888", "", !!l.voce)}<div class="who"><b>${l.voce ? "Você" : esc(l.nome)}</b><span class="muted small">${l.checkins} check-ins · ${fmtInt(l.minutos ?? 0)} min</span></div>
      <span class="display pts${l.voce ? " accent" : ""}">${fmtInt(l.pontos)}</span></div>`).join("") : `<p class="muted">Ninguém pontuou ainda nesse período.</p>`}</div>`;
  document.querySelectorAll<HTMLButtonElement>("#rank [data-p]").forEach((b) => b.addEventListener("click", () => { periodo = b.dataset.p as Periodo; void renderRank(); }));
}

async function renderGroup(): Promise<void> {
  const { grupos } = await api<{ grupos: Grupo[] }>("/grupos");
  const g = grupos.find((x) => x.desafio) ?? grupos[0];
  if (!g) {
    $("#group").innerHTML = `<p class="muted small">Meu grupo</p><h2 class="display h24">Sem grupo ainda</h2><p class="muted" style="margin:12px 0 20px">Chame de 3 a 5 amigos, montem um grupo e comecem um desafio!</p><a class="btn primary block" href="criar-grupo.html">Criar grupo</a>`;
    return;
  }
  const d = g.desafio;
  const pos = d?.minha_posicao;
  const unidade = d?.criterio === "pontos" ? "pts" : d?.criterio === "minutos" ? "min" : "check-ins";
  const valor = pos ? (d!.criterio === "pontos" ? pos.pontos : d!.criterio === "minutos" ? pos.minutos : pos.checkins) : 0;
  $("#group").innerHTML = `<div class="card-h"><div><p class="muted small">Meu grupo</p><h2 class="display h24">${esc(g.nome)}</h2></div>${avatarStack(g.membros, "s32")}</div>
    ${d ? `<div class="card inset ch"><div class="between"><b>${esc(d.titulo)}</b><span class="muted small">${esc(d.criterio_label)}</span></div>
      <p class="display h28">Dia <span class="accent">${d.dia}</span> de ${d.dias}</p><div class="progress thin"><i style="width:${(d.dia / d.dias) * 100}%"></i></div>
      <p class="muted small">${d.restantes} dias restantes</p></div>
      <div class="between pos-me"><div><p class="muted small">Sua posição no grupo</p><b>${pos?.posicao ?? "–"}º lugar · ${fmtInt(valor)} ${unidade}</b></div><span style="font-size:22px">${pos?.posicao === 1 ? "🔥" : ""}</span></div>`
      : `<div class="card inset ch"><b>Sem desafio ativo</b><p class="muted small">Ninguém começou um desafio ainda. Que tal criar um?</p></div>`}
    <a class="btn primary block" href="grupos.html?id=${g.id}" style="margin-top:auto">Ver desafio →</a>`;
}

async function load(): Promise<void> {
  const r = await api<{ sessao: Sessao | null }>("/sessao");
  sessao = r.sessao; lastSync = Date.now(); lastBlock = sessao ? Math.floor(sessao.segundos / sessao.bloco_segundos) : 0;
  renderConn(); renderSession(); syncPlayer(sessao);
  await Promise.all([renderCheckin(), renderWeek(), renderRank(), renderGroup()]);
}

$("#bell").addEventListener("click", () => toast("Nenhuma novidade por enquanto."));
await load().catch((e: Error) => toast(e.message, "err"));

clearInterval(tick);
tick = window.setInterval(paintTimer, 1000);
window.setInterval(async () => {
  if (!sessao?.conectado) return;
  try {
    const r = await api<{ sessao: Sessao | null }>("/sessao/heartbeat", { method: "POST", body: {} });
    if (!r.sessao) { sessao = null; renderConn(); renderSession(); return; }
    sessao = r.sessao; lastSync = Date.now();
  } catch { /* offline: mantém o relógio local; o servidor aplica a tolerância (RNF11) */ }
}, 15000);
