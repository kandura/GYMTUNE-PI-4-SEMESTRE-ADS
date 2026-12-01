import { useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Share, View } from "react-native";
import { useAviso } from "../../components/Aviso";
import { Avatar, Barra, Botao, Campo, Cartao, Carregando, Erro, Linha, Opcoes, Tela, Texto } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { fmtInt } from "../../lib/format";
import { cor, raio } from "../../lib/theme";
import type { Criterio, Grupo } from "../../lib/types";
import { useCarregar } from "../../lib/useCarregar";

const COR_DIA = { checkin: cor.verde, faltou: cor.vermelho, hoje: cor.laranja, seguir: cor.borda } as const;
const NOME_DIA = { checkin: "check-in feito", faltou: "faltou", hoje: "hoje", seguir: "a seguir" } as const;

export default function GrupoDetalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const nav = useNavigation();
  const avisar = useAviso();
  const { usuario } = useAuth();
  const [novo, setNovo] = useState(false);
  const [criterio, setCriterio] = useState<Criterio>("checkins");
  const [dias, setDias] = useState("40");
  const [erro, setErro] = useState("");
  const { dados: g, erro: erroCarga, recarregar } = useCarregar(() => api<Grupo>(`/grupos/${id}`));

  useEffect(() => { if (g) nav.setOptions({ title: g.nome }); }, [g, nav]);

  async function criarDesafio() {
    setErro("");
    try {
      await api(`/grupos/${id}/desafios`, { body: { criterio, dias: Number(dias) } });
      setNovo(false); avisar("Desafio criado! Bora competir 🔥", "ok"); await recarregar();
    } catch (e) { setErro((e as Error).message); }
  }

  if (!g) return <Tela topo={false}>{erroCarga ? <Erro texto={erroCarga} /> : <Carregando />}</Tela>;
  const d = g.desafio;
  return (
    <Tela topo={false} aoAtualizar={recarregar}>
      <Cartao>
        {d ? (
          <>
            <Texto pequeno laranja negrito>{g.nome} · {d.titulo}</Texto>
            <Texto negrito style={{ fontSize: 18 }}>Seus check-ins, dia por dia</Texto>
            <Texto style={{ fontSize: 22, fontWeight: "800" }}>Dia <Texto laranja negrito style={{ fontSize: 22 }}>{d.dia}</Texto> de {d.dias}</Texto>
            <Barra fino valor={d.dia / d.dias} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
              {(g.calendario ?? []).map((c) => (
                <View key={c.n} accessibilityLabel={`Dia ${c.n}: ${NOME_DIA[c.status]}`}
                  style={{ width: 34, height: 34, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: c.status === "seguir" ? "transparent" : COR_DIA[c.status] + "33",
                    borderWidth: c.hoje ? 2 : 1, borderColor: COR_DIA[c.status] }}>
                  <Texto pequeno negrito style={{ color: c.status === "seguir" ? cor.suave : COR_DIA[c.status] }}>{c.n}</Texto>
                </View>
              ))}
            </View>
            <Linha>{(["checkin", "faltou", "hoje", "seguir"] as const).map((k) => (
              <Linha key={k}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: COR_DIA[k] }} /><Texto pequeno suave>{k === "checkin" ? "Check-in" : k === "faltou" ? "Faltou" : k === "hoje" ? "Hoje" : "A seguir"}</Texto></Linha>
            ))}</Linha>
          </>
        ) : (
          <>
            <Texto pequeno laranja negrito>{g.nome}</Texto>
            <Texto negrito style={{ fontSize: 20 }}>Sem desafio ativo</Texto>
            <Texto suave>{g.qtd_membros < 3 ? "Pra começar um desafio, o grupo precisa de pelo menos 3 pessoas." : "Que tal criar o primeiro desafio do grupo?"}</Texto>
          </>
        )}
      </Cartao>

      <Cartao>
        <Texto negrito style={{ fontSize: 18 }}>Ranking do grupo</Texto>
        {d ? d.ranking.map((m) => {
          const eu = m.usuario_id === usuario?.id;
          return (
            <Linha key={m.usuario_id}>
              <Texto negrito laranja={m.posicao === 1 || eu} suave={!(m.posicao === 1 || eu)} style={{ width: 22 }}>{m.posicao}</Texto>
              <Avatar iniciais={m.iniciais} cor={m.cor} tam={36} destaque={eu} />
              <View style={{ flex: 1 }}><Texto negrito>{eu ? "Você" : m.nome}</Texto><Texto pequeno suave>{m.checkins} check-ins · {fmtInt(m.minutos)} min</Texto></View>
              <Texto negrito laranja={eu}>{fmtInt(m.pontos)} pts</Texto>
            </Linha>
          );
        }) : g.membros.map((m) => (
          <Linha key={m.id}><Avatar iniciais={m.iniciais} cor={m.cor} tam={36} /><Texto negrito>{m.nome}</Texto></Linha>
        ))}
      </Cartao>

      <Cartao>
        <Texto pequeno suave>Código do grupo</Texto>
        <Texto negrito laranja style={{ fontSize: 26, letterSpacing: 2 }}>{g.codigo}</Texto>
        <Botao tipo="normal" icone="share-social" texto="Convidar membro" aoTocar={() => { void Share.share({ message: `Entra no meu grupo ${g.nome} no GymTune! Código: ${g.codigo}` }); }} />
        {g.papel === "admin" ? <Botao texto="Criar novo desafio" aoTocar={() => { setErro(""); setNovo(true); }} /> : null}
      </Cartao>

      <Modal visible={novo} transparent animationType="fade" onRequestClose={() => setNovo(false)}>
        <View style={{ flex: 1, backgroundColor: "#000A", justifyContent: "center", padding: 20 }}>
          <View style={{ backgroundColor: cor.card, borderRadius: raio.lg, padding: 18, gap: 12, borderWidth: 1, borderColor: cor.borda }}>
            <Texto negrito style={{ fontSize: 20 }}>Novo desafio</Texto>
            <Texto pequeno suave>{g.nome} · só pode ter um desafio de cada tipo ao mesmo tempo.</Texto>
            <Texto pequeno suave negrito>Quem vence?</Texto>
            <Opcoes valor={criterio} aoMudar={setCriterio} opcoes={[{ v: "checkins", t: "Check-ins" }, { v: "pontos", t: "Pontos" }, { v: "minutos", t: "Minutos" }]} />
            <Campo rotulo="Quantos dias?" value={dias} onChangeText={setDias} keyboardType="number-pad" maxLength={3} />
            <Erro texto={erro} />
            <Botao texto="Criar desafio" aoTocar={criarDesafio} />
            <Botao tipo="normal" texto="Cancelar" aoTocar={() => setNovo(false)} />
          </View>
        </View>
      </Modal>
    </Tela>
  );
}
