import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";
import { Cartao, Erro, Linha, Pilula, Tela, Texto } from "../components/ui";
import { api } from "../lib/api";
import { quando } from "../lib/format";
import { cor } from "../lib/theme";
import type { Historico as H } from "../lib/types";
import { useCarregar } from "../lib/useCarregar";

const NOME: Record<string, string> = { musica: "Música", checkin: "Check-in", bonus: "Bônus" };
const STATUS: Record<string, ["ok" | "off", string]> = { finalizada: ["ok", "Finalizada"], descartada: ["off", "Cancelado"] };

export default function Historico() {
  const { dados: h, erro, recarregar } = useCarregar(() => api<H>("/historico"));
  return (
    <Tela topo={false} aoAtualizar={recarregar}>
      <Texto suave>Aqui você vê todos os seus pontos e treinos, tudo anotadinho.</Texto>
      <Erro texto={erro} />
      <Cartao>
        <Texto negrito style={{ fontSize: 18 }}>Seus pontos</Texto>
        {h?.pontos.length === 0 ? <Texto suave>Nenhum ponto ainda.</Texto> : null}
        {h?.pontos.map((p, i) => (
          <Linha key={i}>
            <Ionicons name={p.origem === "musica" ? "musical-notes" : "location"} size={18} color={p.origem === "musica" ? cor.laranja : cor.verde} />
            <View style={{ flex: 1 }}><Texto>{NOME[p.origem] ?? p.origem}{p.minutos ? ` · ${p.minutos} min` : ""}</Texto><Texto pequeno suave>{quando(p.quando)}</Texto></View>
            <Texto negrito verde={p.qtd > 0}>+{p.qtd} pts</Texto>
          </Linha>
        ))}
      </Cartao>
      <Cartao>
        <Texto negrito style={{ fontSize: 18 }}>Seus treinos</Texto>
        {h?.sessoes.length === 0 ? <Texto suave>Nenhum treino ainda.</Texto> : null}
        {h?.sessoes.map((s, i) => (
          <Linha key={i}>
            <View style={{ flex: 1 }}><Texto>{quando(s.inicio)}</Texto><Texto pequeno suave>{s.minutos} min · +{s.pontos} pts</Texto></View>
            <Pilula texto={STATUS[s.status]?.[1] ?? s.status} tipo={STATUS[s.status]?.[0] ?? "off"} />
          </Linha>
        ))}
      </Cartao>
    </Tela>
  );
}
