import { useEffect, useState } from "react";
import { View } from "react-native";
import { Avatar, AvatarPilha, Cartao, Erro, Linha, Opcoes, Tela, Texto, Titulo } from "../../components/ui";
import { api } from "../../lib/api";
import { fmtInt } from "../../lib/format";
import { cor } from "../../lib/theme";
import type { Periodo, RankingResp } from "../../lib/types";
import { useCarregar } from "../../lib/useCarregar";

const MEDALHA = ["🥇", "🥈", "🥉"];

export default function Ranking() {
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [escopo, setEscopo] = useState<"grupos" | "usuarios">("grupos");
  const { dados, erro, recarregar } = useCarregar(() => api<RankingResp>(`/ranking?periodo=${periodo}&escopo=${escopo}`));
  useEffect(() => { void recarregar(); }, [periodo, escopo, recarregar]);

  const nomePeriodo = { semana: "da semana", mes: "do mês", ano: "do ano" }[periodo];
  const rotulo = periodo === "mes" ? dados?.rotulo : periodo === "ano" ? String(new Date().getFullYear()) : "Esta semana";

  return (
    <Tela aoAtualizar={recarregar}>
      <Titulo sub={`Ranking ${nomePeriodo} · atualizado ${dados?.atualizado ?? "agora"}`}>Ranking da academia</Titulo>
      <Opcoes valor={escopo} aoMudar={setEscopo} opcoes={[{ v: "grupos", t: "Grupos" }, { v: "usuarios", t: "Pessoas" }]} />
      <Opcoes valor={periodo} aoMudar={setPeriodo} opcoes={[{ v: "semana", t: "Semana" }, { v: "mes", t: "Mês" }, { v: "ano", t: "Ano" }]} />
      {rotulo ? <Texto suave pequeno style={{ textAlign: "center" }}>{rotulo}</Texto> : null}
      <Erro texto={erro} />

      {dados?.linhas.length === 0 ? <Cartao><Texto suave>Ninguém pontuou ainda nesse período.</Texto></Cartao> : null}

      {dados?.linhas.map((l) => {
        const meu = escopo === "grupos" ? l.meu_grupo : l.voce;
        return (
          <Cartao key={`${l.posicao}-${l.grupo_id ?? l.usuario_id}`} destaque={!!meu} style={{ paddingVertical: 12 }}>
            <Linha>
              <Texto style={{ width: 30, fontSize: l.posicao <= 3 ? 22 : 16, fontWeight: "800", textAlign: "center", color: meu ? cor.laranja : cor.suave }}>
                {l.posicao <= 3 ? MEDALHA[l.posicao - 1] : l.posicao}
              </Texto>
              {escopo === "grupos" ? <AvatarPilha membros={l.membros ?? []} tam={30} /> : <Avatar iniciais={l.iniciais ?? "?"} cor={l.cor ?? "#888"} tam={38} destaque={!!l.voce} />}
              <View style={{ flex: 1 }}>
                <Texto negrito linhas={1}>{escopo === "usuarios" && l.voce ? "Você" : l.nome}{escopo === "grupos" && l.meu_grupo ? "  · seu grupo" : ""}</Texto>
                <Texto pequeno suave>{escopo === "grupos" ? `${l.qtd_membros} membros · ` : ""}{l.checkins} check-ins{escopo === "usuarios" ? ` · ${fmtInt(l.minutos ?? 0)} min` : ""}</Texto>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Texto negrito laranja={!!meu}>{fmtInt(l.pontos)} pts</Texto>
                {escopo === "grupos" && l.variacao ? <Texto pequeno style={{ color: l.variacao > 0 ? cor.verde : cor.vermelho }}>{l.variacao > 0 ? `▲ ${l.variacao}` : `▼ ${-l.variacao}`}</Texto> : null}
              </View>
            </Linha>
          </Cartao>
        );
      })}

      <Texto pequeno suave>Como funciona: 10 pts a cada 15 min de música + 20 pts por check-in. Se empatar, ganha quem tem mais check-ins.</Texto>
    </Tela>
  );
}
