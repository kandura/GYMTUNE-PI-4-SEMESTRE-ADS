import { api } from "../api.js";
import { icon } from "../icons.js";
import { mountShell, pageHead } from "../layout.js";
import { syncPlayer } from "../player.js";
import { capabilities, proveConnection } from "../radio-detect.js";
import type { Radio, Sessao } from "../types.js";
import { $, askText, esc, toast } from "../ui.js";

const { main } = await mountShell("radios");
const caps = capabilities();

main.innerHTML = `${pageHead("Rádios da academia", "Academia Ritmo — Unidade Centro · escolha um rádio e conecte pra liberar a música",
  `<span class="chip">${icon("bluetooth", "xs")}${caps.bluetooth ? "Bluetooth ligado" : "Sem Bluetooth neste aparelho"}</span><span class="chip">${icon("wifi", "xs")}Wi-Fi da academia</span>`)}
  <section id="banner"></section>
  <div class="between"><h2 class="display h20">Rádios da academia</h2><span class="muted small" id="count"></span></div>
  <div class="radios" id="grid"></div>
  <section class="card between qr"><div><b>Não achou o seu rádio?</b><p class="muted small">No iPhone o Bluetooth do navegador não funciona. Entre no Wi-Fi da academia ou use o QR Code da recepção.</p></div>
    <button class="btn" id="qr">${icon("qr")} Usar QR Code</button></section>`;

function bars(n: number): string {
  return `<span class="signal">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? "on" : ""}" style="height:${4 + i * 3}px"></i>`).join("")}</span>`;
}

function card(r: Radio, cur: Sessao | null): string {
  const here = cur?.conectado && cur.radio.id === r.id;
  const off = r.status === "offline";
  const tipo = r.tipo === "bluetooth" ? `${icon("bluetooth", "xs")}Bluetooth` : `${icon("wifi", "xs")}Wi-Fi local`;
  const btn = off ? `<button class="btn block" disabled>Fora do ar</button>`
    : here ? `<button class="btn block connected" disabled>${icon("check")} Conectado</button>`
    : `<button class="btn primary block" data-connect="${r.id}">Conectar</button>`;
  return `<article class="card radio${here ? " here" : ""}${off ? " is-off" : ""}">
    <div class="between"><span class="r-ico" style="--c:${r.cor}">${icon("eq")}</span><span class="pill ${off ? "off" : "ok"}"><span class="dot"></span>${off ? "Offline" : "Online"}</span></div>
    <h3 class="display h22" style="margin-top:14px">${esc(r.nome)}</h3><p class="muted small">Estilo: ${esc(r.estilo)}</p>
    <div class="r-meta"><span class="chip sm">${tipo}</span>${bars(off ? 0 : r.sinal)}<span class="muted small">${off ? "—" : `${r.ouvindo} ouvindo`}</span></div>
    <p class="muted small r-track">${off ? "Rádio fora do ar" : `♪ ${esc(r.artista)} — ${esc(r.faixa)}`}</p>${btn}</article>`;
}

let radios: Radio[] = [];
async function load(): Promise<void> {
  const d = await api<{ radios: Radio[]; conectado: Sessao | null; online: number; total: number }>("/radios");
  radios = d.radios;
  $("#count").textContent = `${d.total} pontos · ${d.online} online`;
  const c = d.conectado;
  syncPlayer(c);
  $("#banner").innerHTML = c ? `<div class="card banner"><div class="conn-l"><span class="conn-ico">${icon("eq")}</span><div><b>Você está conectado: ${esc(c.radio.nome)}</b>
      <p class="muted small">${esc(c.radio.estilo)} · via ${c.tipo_conexao === "bluetooth" ? "Bluetooth" : "Wi-Fi"} · treino rolando (${String(Math.floor(c.segundos / 60)).padStart(2, "0")}:${String(c.segundos % 60).padStart(2, "0")})</p></div></div>
      <div class="conn-r"><div><span class="eyebrow-label">Tocando agora</span><b>${esc(c.radio.artista)} — ${esc(c.radio.faixa)}</b></div><button class="btn" id="disc">Desconectar</button></div></div>`
    : `<div class="card banner off"><div class="conn-l"><span class="conn-ico off">${icon("radio")}</span><div><b>Música bloqueada 🔒</b><p class="muted small">Escolha um rádio abaixo e clique em Conectar. A música toca e seu treino começa.</p></div></div></div>`;
  $("#grid").innerHTML = radios.map((r) => card(r, c)).join("");
  document.querySelector("#disc")?.addEventListener("click", async () => { await api("/radios/desconectar", { method: "POST", body: {} }); toast("Você desconectou. Seu treino fica pausado por 5 minutos. Se não voltar nesse tempo, ele é cancelado."); await load(); });
  document.querySelectorAll<HTMLButtonElement>("[data-connect]").forEach((b) => b.addEventListener("click", () => connect(Number(b.dataset.connect), b)));
}

async function connect(id: number, btn: HTMLButtonElement): Promise<void> {
  const r = radios.find((x) => x.id === id)!;
  btn.disabled = true; btn.textContent = "Conectando…";
  try {
    const ident = await proveConnection(r);
    const res = await api<{ checkin: { novo: boolean; pontos: number } }>(`/radios/${id}/conectar`, { method: "POST", body: { identificador: ident } });
    toast(res.checkin.novo ? `Conectou no ${r.nome}! Seu check-in saiu: +${res.checkin.pontos} pts` : `Conectou no ${r.nome}. Música liberada! 🎶`, "ok");
    await load();
  } catch (e) { toast((e as Error).message, "err"); await load(); }
}

$("#qr").addEventListener("click", async () => {
  const code = await askText("Check-in com QR Code", "Olhe o QR Code na recepção e digite o código que está escrito embaixo dele.", "GYMTUNE-RITMO-CENTRO", "Fazer check-in");
  if (!code) return;
  try {
    const r = await api<{ novo: boolean; pontos: number }>("/checkin/qr", { method: "POST", body: { codigo: code } });
    toast(r.novo ? `Check-in confirmado! +${r.pontos} pts` : "Você já fez o check-in de hoje. Tá tudo certo!", r.novo ? "ok" : "");
  } catch (e) { toast((e as Error).message, "err"); }
});

await load().catch((e: Error) => toast(e.message, "err"));
