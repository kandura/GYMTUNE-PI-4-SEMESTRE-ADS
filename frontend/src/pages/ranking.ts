import { api } from "../api.js";
import { mountShell, pageHead } from "../layout.js";
import type { LinhaRanking, Periodo, RankingResp } from "../types.js";
import { $, avatarStack, esc, fmtInt, toast } from "../ui.js";

const { main } = await mountShell("ranking");
const ORDER: Periodo[] = ["mes", "semana", "ano"];
let periodo: Periodo = "mes";
let showAll = false;

main.innerHTML = `<div id="head"></div><div id="podium" class="podium"></div><section class="card table" id="table"></section>`;

function label(r: RankingResp): string {
  if (periodo === "mes") return r.rotulo ?? "";
  if (periodo === "ano") return String(new Date().getFullYear());
  return "Esta semana";
}
const periodName = { semana: "da semana", mes: "do mês", ano: "do ano" };

function podiumCard(l: LinhaRanking, medal: "ouro" | "prata" | "bronze"): string {
  const t = { ouro: "1º lugar · Ouro", prata: "2º lugar · Prata", bronze: "3º lugar · Bronze" }[medal];
  return `<article class="card pod ${medal}"><span class="trophy">🏆</span><span class="medal">${t}</span><h3 class="display h22">${esc(l.nome)}</h3>
    ${avatarStack(l.membros ?? [], "s36")}<p class="display pts">${fmtInt(l.pontos)} pts</p><p class="muted small">${l.qtd_membros} membros · ${l.checkins} check-ins</p></article>`;
}

function variation(v = 0): string {
  return v > 0 ? `<span class="up">▲ ${v}</span>` : v < 0 ? `<span class="down">▼ ${-v}</span>` : `<span class="muted">—</span>`;
}

async function render(): Promise<void> {
  const r = await api<RankingResp>(`/ranking?periodo=${periodo}&escopo=grupos`);
  const rows = r.linhas;
  $("#head").innerHTML = pageHead("Ranking da academia", `Academia Ritmo — Unidade Centro · ranking ${periodName[periodo]} · atualizado ${r.atualizado}`,
    `<button class="btn primary sm" id="period" title="Clique pra trocar: mês, semana ou ano">${esc(label(r))}</button>`);
  $("#period").addEventListener("click", () => { periodo = ORDER[(ORDER.indexOf(periodo) + 1) % 3]!; void render(); });
  const [g1, g2, g3] = rows;
  $("#podium").innerHTML = g1 && g2 && g3 ? `${podiumCard(g2, "prata")}${podiumCard(g1, "ouro")}${podiumCard(g3, "bronze")}` : "";
  const rest = (showAll ? rows : rows.slice(0, 10)).slice(3);
  $("#table").innerHTML = `<div class="trow thead"><span>POS</span><span>GRUPO</span><span class="r">MEMBROS</span><span class="r">CHECK-INS</span><span class="r">PONTOS</span><span class="r">VS. ${{ semana: "ANT.", mes: "OUT", ano: "ANO ANT." }[periodo]}</span></div>
    ${rest.map((l) => `<div class="trow${l.meu_grupo ? " self" : ""}"><span class="display pos ${l.meu_grupo ? "accent" : "muted"}">${l.posicao}</span>
      <span class="grp">${avatarStack(l.membros ?? [], "s32")}<b>${esc(l.nome)}</b>${l.meu_grupo ? `<em class="tag">Seu grupo</em>` : ""}</span>
      <span class="r muted">${l.qtd_membros}</span><span class="r muted">${l.checkins}</span><b class="r display${l.meu_grupo ? " accent" : ""}">${fmtInt(l.pontos)} pts</b><span class="r">${variation(l.variacao)}</span></div>`).join("")}
    <div class="between foot"><span class="muted small">Como funciona: 10 pts a cada 15 min de música + 20 pts por check-in. Se empatar, ganha quem tem mais check-ins.</span>
    ${rows.length > 10 ? `<button class="link-btn" id="all">${showAll ? "Mostrar menos" : `Ver todos os ${r.total_grupos} grupos →`}</button>` : ""}</div>`;
  document.querySelector("#all")?.addEventListener("click", () => { showAll = !showAll; void render(); });
}

await render().catch((e: Error) => toast(e.message, "err"));
