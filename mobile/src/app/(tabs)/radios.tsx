import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { View } from "react-native";
import { useAviso } from "../../components/Aviso";
import { ScannerQr } from "../../components/ScannerQr";
import { Botao, Cartao, Erro, Linha, Pilula, Tela, Texto, Titulo } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { usePlayer } from "../../lib/player";
import { cor } from "../../lib/theme";
import type { Radio, Sessao } from "../../lib/types";
import { useCarregar } from "../../lib/useCarregar";

function Sinal({ n }: { n: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2 }}>
      {[1, 2, 3, 4].map((i) => <View key={i} style={{ width: 4, height: 4 + i * 3, borderRadius: 1, backgroundColor: i <= n ? cor.verde : cor.borda }} />)}
    </View>
  );
}

export default function Radios() {
  const { usuario } = useAuth();
  const avisar = useAviso();
  const { definirSessao } = usePlayer();
  const [conectando, setConectando] = useState<number | null>(null);
  const [qr, setQr] = useState(false);

  const { dados, erro, recarregar } = useCarregar(async () => {
    const d = await api<{ radios: Radio[]; conectado: Sessao | null; online: number; total: number }>("/radios");
    definirSessao(d.conectado);
    return d;
  });

  async function conectar(r: Radio) {
    setConectando(r.id);
    try {
      // No modo de teste o servidor "finge" ser o rádio e entrega o código dele.
      // Com aparelho de verdade, aqui entra a leitura do Bluetooth / Wi-Fi da academia.
      const { identificador } = await api<{ identificador: string }>(`/demo/identificador/${r.id}`);
      const res = await api<{ checkin: { novo: boolean; pontos: number } }>(`/radios/${r.id}/conectar`, { method: "POST", body: { identificador } });
      avisar(res.checkin.novo ? `Conectou no ${r.nome}! Seu check-in saiu: +${res.checkin.pontos} pts` : `Conectou no ${r.nome}. Música liberada! 🎶`, "ok");
    } catch (e) { avisar((e as Error).message, "err"); }
    setConectando(null);
    await recarregar();
  }

  async function desconectar() {
    try {
      await api("/radios/desconectar", { method: "POST", body: {} });
      avisar("Você desconectou. Seu treino fica pausado por 5 minutos. Se não voltar nesse tempo, ele é cancelado.");
    } catch (e) { avisar((e as Error).message, "err"); }
    await recarregar();
  }

  async function checkinQr(codigo: string) {
    try {
      const r = await api<{ novo: boolean; pontos: number }>("/checkin/qr", { method: "POST", body: { codigo } });
      avisar(r.novo ? `Check-in confirmado! +${r.pontos} pts` : "Você já fez o check-in de hoje. Tá tudo certo!", r.novo ? "ok" : "");
      setQr(false);
    } catch (e) { avisar((e as Error).message, "err"); }
  }

  const c = dados?.conectado ?? null;
  return (
    <Tela aoAtualizar={recarregar}>
      <Titulo sub={`${usuario?.academia ?? "Academia"} — ${usuario?.unidade ?? ""} · escolha um rádio e conecte pra liberar a música`}>Rádios da academia</Titulo>
      <Erro texto={erro} />

      {c ? (
        <Cartao style={{ borderColor: cor.verde + "66" }}>
          <Linha><Ionicons name="musical-notes" size={22} color={cor.verde} />
            <View style={{ flex: 1 }}><Texto negrito>Você está conectado: {c.radio.nome}</Texto>
              <Texto pequeno suave>{c.radio.estilo} · via {c.tipo_conexao === "bluetooth" ? "Bluetooth" : "Wi-Fi"} · treino rolando</Texto></View></Linha>
          <Texto pequeno suave>Tocando agora</Texto>
          <Texto negrito>{c.radio.artista} — {c.radio.faixa}</Texto>
          <Botao pequeno tipo="normal" texto="Desconectar" aoTocar={desconectar} />
        </Cartao>
      ) : (
        <Cartao>
          <Linha><Ionicons name="lock-closed" size={22} color={cor.suave} />
            <View style={{ flex: 1 }}><Texto negrito>Música bloqueada 🔒</Texto>
              <Texto pequeno suave>Escolha um rádio abaixo e toque em Conectar. A música toca e seu treino começa.</Texto></View></Linha>
        </Cartao>
      )}

      <Linha><Texto negrito style={{ fontSize: 18, flex: 1 }}>Rádios da academia</Texto>
        <Texto pequeno suave>{dados ? `${dados.total} pontos · ${dados.online} online` : ""}</Texto></Linha>

      {dados?.radios.map((r) => {
        const aqui = c?.conectado && c.radio.id === r.id;
        const off = r.status === "offline";
        return (
          <Cartao key={r.id} destaque={!!aqui} style={off ? { opacity: 0.6 } : undefined}>
            <Linha>
              <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: r.cor + "33", alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="musical-notes" size={22} color={r.cor} /></View>
              <View style={{ flex: 1 }}><Texto negrito style={{ fontSize: 17 }}>{r.nome}</Texto><Texto pequeno suave>Estilo: {r.estilo}</Texto></View>
              <Pilula texto={off ? "Offline" : "Online"} tipo={off ? "off" : "ok"} />
            </Linha>
            <Linha>
              <Ionicons name={r.tipo === "bluetooth" ? "bluetooth" : "wifi"} size={16} color={cor.suave} />
              <Texto pequeno suave>{r.tipo === "bluetooth" ? "Bluetooth" : "Wi-Fi local"}</Texto>
              <Sinal n={off ? 0 : r.sinal} />
              <Texto pequeno suave>{off ? "—" : `${r.ouvindo} ouvindo`}</Texto>
            </Linha>
            <Texto pequeno suave linhas={1}>{off ? "Rádio fora do ar" : `♪ ${r.artista ?? ""} — ${r.faixa ?? ""}`}</Texto>
            {off ? <Botao texto="Fora do ar" tipo="normal" desligado aoTocar={() => undefined} />
              : aqui ? <Botao texto="Conectado" tipo="normal" icone="checkmark" desligado aoTocar={() => undefined} />
              : <Botao texto={conectando === r.id ? "Conectando…" : "Conectar"} aoTocar={() => conectar(r)} carregando={conectando === r.id} />}
          </Cartao>
        );
      })}

      <Cartao>
        <Texto negrito>Não achou o seu rádio?</Texto>
        <Texto pequeno suave>Entre no Wi-Fi da academia ou use o QR Code da recepção pra fazer o check-in.</Texto>
        <Botao tipo="normal" texto="Usar QR Code" icone="qr-code" aoTocar={() => setQr(true)} />
      </Cartao>

      <ScannerQr aberto={qr} aoFechar={() => setQr(false)} aoLer={checkinQr} />
    </Tela>
  );
}
