import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { api, sessao as login, urlAudio } from "./api";
import type { Sessao } from "./types";

export type EstadoAudio = "parado" | "carregando" | "tocando" | "pausado" | "erro";

interface PlayerCtx {
  sessao: Sessao | null;
  /** Hora (em ms) em que o servidor nos contou o tempo do treino. Serve pro cronômetro andar sozinho. */
  recebidoEm: number;
  estado: EstadoAudio;
  detalheErro: string;
  volume: number;
  definirSessao: (s: Sessao | null) => void;
  recarregar: () => Promise<void>;
  limpar: () => void;
  alternar: () => void;
  mudarVolume: (v: number) => void;
}

const Ctx = createContext<PlayerCtx | null>(null);
export function usePlayer(): PlayerCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePlayer precisa estar dentro do PlayerProvider");
  return c;
}

/**
 * Cuida de duas coisas que valem pro app inteiro:
 *  1) o treino (guarda a sessão e avisa o servidor a cada 15 s que você continua conectado);
 *  2) a música (toca o rádio em que você está conectado e para se você desconectar).
 */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [recebidoEm, setRecebidoEm] = useState(Date.now());
  const [estado, setEstado] = useState<EstadoAudio>("parado");
  const [detalheErro, setDetalheErro] = useState("");
  const [volume, setVolume] = useState(0.8);
  const player = useRef<AudioPlayer | null>(null);
  const fonte = useRef("");
  const pausouDeProposito = useRef(false);

  const definirSessao = useCallback((s: Sessao | null) => { setSessao(s); setRecebidoEm(Date.now()); }, []);

  const recarregar = useCallback(async () => {
    if (!login.token) return;
    const r = await api<{ sessao: Sessao | null }>("/sessao");
    definirSessao(r.sessao);
  }, [definirSessao]);

  const limpar = useCallback(() => {
    setSessao(null);
    pausouDeProposito.current = false;
  }, []);

  // Cria o tocador uma vez só.
  useEffect(() => {
    const p = createAudioPlayer(null);
    p.volume = 0.8;
    player.current = p;
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "doNotMix", shouldPlayInBackground: true }).catch(() => undefined);
    const sub = p.addListener("playbackStatusUpdate", (st) => {
      if (!fonte.current) return;
      if (st.error) { setDetalheErro(st.error); setEstado("erro"); return; }
      if (st.playing) { setDetalheErro(""); setEstado("tocando"); return; }
      if (st.isBuffering || !st.isLoaded) { setEstado("carregando"); return; }
      setEstado("pausado");
    });
    return () => { sub.remove(); p.remove(); player.current = null; };
  }, []);

  // Liga/desliga a música conforme a conexão com o rádio.
  const alvo = sessao?.conectado && sessao.radio.audio ? urlAudio(sessao.radio.id) : "";
  useEffect(() => {
    const p = player.current;
    if (!p) return;
    if (!alvo) {
      if (fonte.current) { p.pause(); fonte.current = ""; }
      setEstado("parado");
      return;
    }
    if (alvo === fonte.current) return;
    fonte.current = alvo;
    setDetalheErro("");
    setEstado("carregando");
    p.replace({ uri: alvo });
    if (!pausouDeProposito.current) p.play();
  }, [alvo]);

  // Avisa o servidor a cada 15 s (batimento). Sem isso o treino é cancelado depois de 5 min.
  const conectado = !!sessao?.conectado;
  useEffect(() => {
    if (!conectado) return;
    const id = setInterval(async () => {
      try {
        const r = await api<{ sessao: Sessao | null }>("/sessao/heartbeat", { method: "POST", body: {} });
        definirSessao(r.sessao);
      } catch { /* sem internet: o cronômetro continua e o servidor aplica a tolerância */ }
    }, 15000);
    return () => clearInterval(id);
  }, [conectado, definirSessao]);

  // Voltou pro app? Pergunta de novo como está o treino.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") recarregar().catch(() => undefined); });
    return () => sub.remove();
  }, [recarregar]);

  const alternar = useCallback(() => {
    const p = player.current;
    if (!p || !fonte.current) return;
    if (estado === "erro") { const f = fonte.current; pausouDeProposito.current = false; setEstado("carregando"); p.replace({ uri: f }); p.play(); return; }
    if (estado === "tocando" || estado === "carregando") { pausouDeProposito.current = true; p.pause(); setEstado("pausado"); return; }
    pausouDeProposito.current = false; p.play();
  }, [estado]);

  const mudarVolume = useCallback((v: number) => {
    const x = Math.max(0, Math.min(1, v));
    setVolume(x);
    if (player.current) player.current.volume = x;
  }, []);

  const valor = useMemo<PlayerCtx>(() => ({ sessao, recebidoEm, estado, detalheErro, volume, definirSessao, recarregar, limpar, alternar, mudarVolume }),
    [sessao, recebidoEm, estado, detalheErro, volume, definirSessao, recarregar, limpar, alternar, mudarVolume]);
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
