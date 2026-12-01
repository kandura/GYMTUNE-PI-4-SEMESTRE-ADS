// Player da música: toca a rádio em que o aluno está conectado.
// Fica numa barrinha no rodapé de todas as telas. Se o aluno desconectar, a música para.
// Dois jeitos de tocar:
//  1) "audio": link de uma rádio da internet (ex.: SomaFM, sem propaganda) -> toca direto, sem parar.
//  2) "playlist": lista de músicas vinda da API do Jamendo -> toca uma depois da outra.
import { api, session } from "./api.js";
import { icon } from "./icons.js";
import { esc } from "./ui.js";
import type { Sessao } from "./types.js";

const PAUSE_KEY = "gt-audio-pausado"; // se o aluno pausou de propósito
let ultimoErro = ""; // detalhe técnico do último erro, pra ajudar a descobrir o problema
type Faixa = { nome: string; artista: string; url: string };

let audio: HTMLAudioElement | null = null;
let bar: HTMLElement | null = null;
let atual: { id: number; nome: string; musica: string } | null = null;
let fila: Faixa[] = [];
let streamUrl = ""; // link da rádio atual
let tentativas: string[] = []; // outros endereços da mesma rádio, caso o primeiro falhe

// Se o endereço da rádio falhar, tenta http:// e outros servidores da SomaFM antes de desistir.
function variantes(u: string): string[] {
  const lista = [u];
  if (u.startsWith("https://")) lista.push("http://" + u.slice(8));
  const m = u.match(/^https?:\/\/ice\d\.somafm\.com(\/.*)$/);
  if (m) for (const h of ["ice2", "ice4", "ice6", "ice1"]) lista.push(`http://${h}.somafm.com${m[1]}`);
  return [...new Set(lista)];
}

function iniciarStream(u: string): void {
  if (!audio) return;
  streamUrl = u;
  tentativas = variantes(u);
  proximaTentativa();
}

function proximaTentativa(): void {
  const alvo = tentativas.shift();
  if (!audio || !alvo) { desenhar("erro"); return; }
  console.info("GymTune: tentando tocar", alvo);
  audio.src = alvo.startsWith("/api/") ? `${alvo}?t=${encodeURIComponent(session.token ?? "")}` : alvo; // nosso servidor repassa a música e confere o login
  void tocar();
}
let posicao = 0;

function desenhar(estado: "tocando" | "pausado" | "bloqueado" | "erro"): void {
  if (!bar) return;
  if (!atual) { bar.hidden = true; return; }
  bar.hidden = false;
  const msg = { tocando: "Tocando agora", pausado: "Pausado", bloqueado: "Clique em tocar para ouvir", erro: `Não consegui carregar essa rádio${ultimoErro ? ` (${ultimoErro})` : ""}. Clique para tentar de novo` }[estado];
  bar.innerHTML = `<button type="button" class="mp-btn" id="mp-toggle" aria-label="${estado === "tocando" ? "Pausar" : "Tocar"}">${icon(estado === "tocando" ? "pause" : "play")}</button>
    <div class="mp-info"><b>${esc(atual.musica)}</b><span>${esc(atual.nome)} · ${msg}</span></div>
    <span class="mp-eq${estado === "tocando" ? " on" : ""}" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    <input type="range" id="mp-vol" min="0" max="1" step="0.05" value="${audio?.volume ?? 0.8}" aria-label="Volume" />`;
  bar.querySelector("#mp-toggle")!.addEventListener("click", () => {
    if (!audio) return;
    if (audio.paused) {
      sessionStorage.removeItem(PAUSE_KEY);
      if (estado === "erro" && streamUrl) { iniciarStream(streamUrl); return; } // tenta tudo de novo
      void tocar();
    } else { sessionStorage.setItem(PAUSE_KEY, "1"); audio.pause(); desenhar("pausado"); }
  });
  bar.querySelector<HTMLInputElement>("#mp-vol")!.addEventListener("input", (e) => {
    const v = (e.target as HTMLInputElement).value;
    if (audio) audio.volume = Number(v);
    localStorage.setItem("gt-volume", v);
  });
}

async function tocar(): Promise<void> {
  if (!audio) return;
  try { await audio.play(); desenhar("tocando"); } catch (e) {
    // o navegador bloqueia som automático até o aluno clicar em algo na página
    desenhar((e as DOMException).name === "NotAllowedError" ? "bloqueado" : "erro");
  }
}

function parar(): void {
  if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
  atual = null; fila = []; posicao = 0; tentativas = []; streamUrl = "";
  desenhar("pausado");
}

function tocarDaFila(): void {
  const f = fila[posicao % fila.length];
  if (!audio || !atual || !f) return;
  atual.musica = `${f.artista} — ${f.nome}`;
  audio.src = f.url;
  void tocar();
}

async function carregarPlaylist(id: number): Promise<void> {
  try {
    const r = await api<{ faixas: Faixa[] }>(`/radios/${id}/playlist`);
    fila = r.faixas.sort(() => Math.random() - 0.5); // embaralha
    posicao = 0;
    tocarDaFila();
  } catch { desenhar("erro"); }
}

/** Chame sempre que souber a sessão atual (ou null). Liga ou desliga a música. */
export function syncPlayer(s: Sessao | null): void {
  if (!bar) return;
  if (!s || !s.conectado || !(s.radio.audio || s.radio.playlist)) { if (atual) parar(); return; }
  const r = s.radio;
  const musica = `${r.artista ?? "Rádio"} — ${r.faixa ?? r.estilo}`;
  if (atual?.id === r.id) { // já tocando esse rádio: só atualiza o nome da música (rádios ao vivo)
    if (r.audio && atual.musica !== musica) { atual.musica = musica; desenhar(audio && !audio.paused ? "tocando" : "pausado"); }
    return;
  }
  atual = { id: r.id, nome: r.nome, musica };
  audio ??= new Audio();
  audio.volume = Number(localStorage.getItem("gt-volume") ?? "0.8");
  audio.onerror = () => { ultimoErro = `erro ${audio?.error?.code ?? "?"} em ${audio ? new URL(audio.src, location.href).host : "?"}`; console.warn("GymTune: falhou", audio?.src, audio?.error); if (tentativas.length) proximaTentativa(); else desenhar("erro"); };
  audio.onended = () => { if (fila.length) { posicao++; tocarDaFila(); } };
  audio.loop = false;
  if (sessionStorage.getItem(PAUSE_KEY)) { desenhar("pausado"); return; }
  if (r.audio) iniciarStream(r.audio); else void carregarPlaylist(r.id);
}

/** Cria a barrinha do player e liga tudo. Chamado pelo layout em todas as telas. */
export async function initPlayer(): Promise<void> {
  bar = document.createElement("div");
  bar.className = "miniplayer"; bar.hidden = true;
  document.body.appendChild(bar);
  const checar = async (heartbeat: boolean) => {
    try {
      const r = await api<{ sessao: Sessao | null }>(heartbeat ? "/sessao/heartbeat" : "/sessao", heartbeat ? { method: "POST", body: {} } : {});
      syncPlayer(r.sessao);
    } catch { /* sem internet: deixa a música como está */ }
  };
  await checar(false);
  window.setInterval(() => void checar(true), 15000); // também avisa o servidor que o aluno continua conectado
}
