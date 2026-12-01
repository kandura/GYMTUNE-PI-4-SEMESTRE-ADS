import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { usePlayer } from "../lib/player";
import { cor, raio } from "../lib/theme";

/** Barrinha da música que aparece embaixo das telas enquanto você está conectado num rádio. */
export function MiniPlayer() {
  const { sessao, estado, detalheErro, volume, alternar, mudarVolume } = usePlayer();
  if (!sessao?.conectado) return null;
  const r = sessao.radio;
  const semAudio = !r.audio;
  const msg = semAudio ? "Esse rádio ainda não tem música liberada no app"
    : estado === "tocando" ? "Tocando agora"
    : estado === "carregando" ? "Carregando…"
    : estado === "pausado" ? "Pausado"
    : estado === "erro" ? `Não consegui carregar essa rádio${detalheErro ? ` (${detalheErro})` : ""}. Toque no ▶ pra tentar de novo`
    : "Toque no ▶ pra ouvir";
  const tocando = estado === "tocando" || estado === "carregando";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: cor.cardAlto, borderTopWidth: 1, borderTopColor: cor.borda, paddingHorizontal: 12, paddingVertical: 10 }}>
      <Pressable onPress={alternar} disabled={semAudio} accessibilityLabel={tocando ? "Pausar" : "Tocar"}
        style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: cor.laranja, alignItems: "center", justifyContent: "center", opacity: semAudio ? 0.4 : 1 }}>
        <Ionicons name={tocando ? "pause" : "play"} size={22} color="#fff" />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: cor.texto, fontWeight: "700" }}>{r.artista ? `${r.artista} — ${r.faixa ?? ""}` : r.nome}</Text>
        <Text numberOfLines={2} style={{ color: estado === "erro" ? cor.vermelho : cor.suave, fontSize: 12 }}>{r.nome} · {msg}</Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 2, backgroundColor: cor.card, borderRadius: raio.pill, paddingHorizontal: 4 }}>
        <Pressable onPress={() => mudarVolume(volume - 0.2)} hitSlop={8} style={{ padding: 6 }} accessibilityLabel="Diminuir volume">
          <Ionicons name="volume-low" size={18} color={cor.suave} />
        </Pressable>
        <Text style={{ color: cor.texto, fontSize: 12, width: 30, textAlign: "center" }}>{Math.round(volume * 100)}%</Text>
        <Pressable onPress={() => mudarVolume(volume + 0.2)} hitSlop={8} style={{ padding: 6 }} accessibilityLabel="Aumentar volume">
          <Ionicons name="volume-high" size={18} color={cor.suave} />
        </Pressable>
      </View>
    </View>
  );
}
