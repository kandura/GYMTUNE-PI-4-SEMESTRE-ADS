import { api } from "../api.js";
import { icon } from "../icons.js";
import { mountShell } from "../layout.js";
import type { Criterio, Grupo } from "../types.js";
import { $, $$, avatar, esc, toast } from "../ui.js";

const { main, user } = await mountShell("grupos");
const COLORS = ["#FF5A36", "#5DCAA5", "#B9B3FF", "#FFD36B", "#7CC8FF", "#FFB199"];
const state = { cor: COLORS[0]!, criterio: "checkins" as Criterio, dias: 40, comDesafio: true };
let created: Grupo | null = null;
const hoje = new Date().toISOString().slice(0, 10);

main.innerHTML = `
  <header class="page-head"><div><nav class="crumb"><a href="grupos.html">Meus grupos</a> <span>/</span> Criar grupo</nav>
    <h1>Criar novo grupo</h1><p>Chame de 3 a 5 pessoas, convide seus amigos e comecem um desafio juntos.</p></div>
    <div class="actions"><a class="btn" href="grupos.html">Cancelar</a><button class="btn primary" id="create">Criar grupo</button></div></header>
  <div class="two">
    <form class="card form" id="form" novalidate>
      <h2 class="step"><i>1</i>Dados do grupo</h2>
      <div class="field"><label for="nome">Nome do grupo</label><div class="input">${icon("users")}<input id="nome" maxlength="40" placeholder="Ex.: Bonde das 7h" /></div></div>
      <div class="field"><label for="desc">Descrição (opcional)</label><div class="input">${icon("lines")}<input id="desc" maxlength="120" placeholder="Turma da musculação de segunda a sexta, às 7h." /></div></div>
      <div class="field"><label>Cor do grupo</label><div class="swatches" id="sw">${COLORS.map((c, i) => `<button type="button" class="sw" style="background:${c}" data-c="${c}" aria-label="Cor ${i + 1}" aria-pressed="${i === 0}"></button>`).join("")}</div></div>
      <hr />
      <div class="between"><h2 class="step"><i>2</i>Primeiro desafio</h2><label class="check opt"><input type="checkbox" id="use" checked /> <span class="tag">Opcional</span></label></div>
      <div id="ch">
        <div class="field"><label>Quem vence?</label><div class="seg" id="crit"><button type="button" data-v="checkins" aria-pressed="true">Mais check-ins</button><button type="button" data-v="pontos" aria-pressed="false">Mais pontos</button><button type="button" data-v="minutos" aria-pressed="false">Mais minutos de música</button></div></div>
        <div class="two-f"><div class="field"><label>Duração</label><div class="seg" id="dias">${[7, 15, 30, 40].map((d) => `<button type="button" data-d="${d}" aria-pressed="${d === 40}">${d} dias</button>`).join("")}</div></div>
        <div class="field"><label for="ini">Início</label><div class="input">${icon("calendar")}<input id="ini" type="date" value="${hoje}" min="${hoje}" /></div></div></div>
      </div>
      <p class="form-error" id="err"></p>
    </form>
    <section class="card form" id="invite"></section>
  </div>`;

function invitePanel(): void {
  const g = created;
  const link = g ? `${location.origin}/grupos.html?codigo=${g.codigo}` : "";
  const slots = Array.from({ length: 5 }, (_, i) => {
    const m = g?.membros[i];
    if (m) return `<div class="slot">${avatar(m.iniciais, m.cor, "s52", m.cor.toLowerCase() === "#ff5a36")}<span>${m.id === user.id ? "Você" : esc(m.nome.split(" ")[0])}</span></div>`;
    if (!g && i === 0) return `<div class="slot">${avatar(user.iniciais, user.cor, "s52", true)}<span>Você</span></div>`;
    return `<div class="slot"><span class="vaga">+</span><span class="muted">Vaga</span></div>`;
  }).join("");
  const n = g ? g.qtd_membros : 1;
  const msg = encodeURIComponent(`Entra no meu grupo ${g?.nome ?? ""} no GymTune! Código: ${g?.codigo ?? ""} ${link}`);
  $("#invite").innerHTML = `<h2 class="step"><i>3</i>Convidar membros</h2><div class="slots">${slots}</div>
    <p class="muted small members-line"><span class="accent">${n}</span> de 5 membros · precisa de pelo menos 3 pra começar o desafio ${n >= 3 ? "✓" : ""}</p>
    <div class="field"><label>Link pra convidar</label><div class="input">${icon("link")}<input id="link" readonly value="${g ? esc(link) : ""}" placeholder="Aparece depois de criar o grupo" /><button type="button" class="copy" id="copy" ${g ? "" : "disabled"}>Copiar</button></div></div>
    <div class="codebox"><span class="muted small">Código do grupo</span><b class="mono">${g ? esc(g.codigo) : "••••••"}</b><span class="muted small">${g ? "Mande pra quem vai entrar" : "Aparece depois de criar"}</span></div>
    <div class="field"><label>Compartilhar via</label><div class="share">
      <a class="shr ${g ? "" : "dis"}" ${g ? `href="https://wa.me/?text=${msg}" target="_blank" rel="noopener"` : ""}>${icon("whatsapp")}WhatsApp</a>
      <button class="shr" type="button" data-share="ig" ${g ? "" : "disabled"}>${icon("instagram")}Instagram</button>
      <a class="shr ${g ? "" : "dis"}" ${g ? `href="mailto:?subject=${encodeURIComponent("Convite GymTune")}&body=${msg}"` : ""}>${icon("mail")}E-mail</a>
      <button class="shr" type="button" data-share="qr" ${g ? "" : "disabled"}>${icon("qr")}Código</button></div></div>
    <div class="field"><label>Convidar por e-mail</label><div class="input"><input id="dest" placeholder="amigo@email.com" ${g ? "" : "disabled"} /><button type="button" class="copy" id="send" ${g ? "" : "disabled"}>Convidar</button></div></div>
    <div class="invites">${(g?.convites ?? []).map((c) => `<div class="between"><span>${esc(c.destino)}</span><span class="pill ${c.status === "aceito" ? "ok" : "warn"}"><span class="dot"></span>${c.status === "aceito" ? "Aceitou" : "Pendente"}</span></div>`).join("")}</div>`;
  if (!g) return;
  $("#copy").addEventListener("click", async () => { await navigator.clipboard?.writeText(link).catch(() => undefined); toast("Link copiado!", "ok"); });
  $$("[data-share]").forEach((b) => b.addEventListener("click", async () => { await navigator.clipboard?.writeText(`${g.codigo} · ${link}`).catch(() => undefined); toast("Copiei o código e o link! É só colar no app e enviar.", "ok"); }));
  $("#send").addEventListener("click", async () => {
    const v = ($("#dest") as HTMLInputElement).value.trim();
    if (v.length < 3) return;
    try { created = await api<Grupo>(`/grupos/${g.id}/convites`, { body: { destino: v } }); toast("Convite anotado!", "ok"); invitePanel(); }
    catch (e) { toast((e as Error).message, "err"); }
  });
}

$$("#sw .sw").forEach((b) => b.addEventListener("click", () => { state.cor = b.dataset.c!; $$("#sw .sw").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));
$$("#crit button").forEach((b) => b.addEventListener("click", () => { state.criterio = b.dataset.v as Criterio; $$("#crit button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));
$$("#dias button").forEach((b) => b.addEventListener("click", () => { state.dias = Number(b.dataset.d); $$("#dias button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));
$("#use").addEventListener("change", (e) => { state.comDesafio = (e.target as HTMLInputElement).checked; $("#ch").style.opacity = state.comDesafio ? "1" : ".4"; $("#ch").style.pointerEvents = state.comDesafio ? "" : "none"; });

$("#create").addEventListener("click", async () => {
  const btn = $("#create") as HTMLButtonElement;
  if (created) { location.href = `grupos.html?id=${created.id}`; return; }
  const nome = ($("#nome") as HTMLInputElement).value.trim();
  const err = $("#err");
  err.textContent = "";
  if (nome.length < 2) { err.textContent = "Escolha um nome pro grupo (pelo menos 2 letras)."; ($("#nome") as HTMLInputElement).focus(); return; }
  btn.disabled = true;
  try {
    created = await api<Grupo>("/grupos", { body: {
      nome, descricao: ($("#desc") as HTMLInputElement).value.trim() || null, cor: state.cor,
      desafio: state.comDesafio ? { criterio: state.criterio, dias: state.dias, inicio: ($("#ini") as HTMLInputElement).value || hoje } : null } });
    toast(`O grupo ${created.nome} foi criado! Agora chame seus amigos.`, "ok");
    btn.textContent = "Abrir grupo"; invitePanel();
    $$("#form input, #form button").forEach((x) => ((x as HTMLInputElement).disabled = true));
  } catch (e) { err.textContent = (e as Error).message; }
  btn.disabled = false;
});

invitePanel();
