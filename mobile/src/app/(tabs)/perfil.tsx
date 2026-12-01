import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { useAviso } from "../../components/Aviso";
import { Avatar, Botao, Cartao, Erro, Linha, Tela, Texto } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { fmtInt, quando } from "../../lib/format";
import { usePlayer } from "../../lib/player";
import { cor } from "../../lib/theme";
import type { Perfil as PerfilT } from "../../lib/types";
import { useCarregar } from "../../lib/useCarregar";

export default function Perfil() {
  const router = useRouter();
  const avisar = useAviso();
  const { sair } = useAuth();
  const { limpar } = usePlayer();
  const { dados: p, erro, recarregar } = useCarregar(() => api<PerfilT>("/perfil"));

  const u = p?.usuario;
  const desde = u ? new Date(u.desde).toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(". de ", "/").replace(" de ", "/") : "";
  const rotulo = (a: PerfilT["atividade"][number]) => a.origem === "musica" ? `Treino finalizado · ${a.minutos} min de música` : a.origem === "checkin" ? "Check-in na academia" : "Bônus";

  async function sairDaConta() { limpar(); await sair(); }

  return (
    <Tela aoAtualizar={recarregar}>
      <Erro texto={erro} />
      {u && p ? (
        <>
          <Linha>
            <Avatar iniciais={u.iniciais} cor={u.cor} tam={64} destaque />
            <View style={{ flex: 1 }}><Texto negrito style={{ fontSize: 22 }}>{u.nome}</Texto><Texto suave pequeno>{u.academia} · na plataforma desde {desde}</Texto></View>
          </Linha>
          <Botao pequeno tipo="normal" texto="Editar perfil" aoTocar={() => avisar("Ainda não dá pra editar o perfil. Isso vem na próxima versão!")} />

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {[
              ["pontos totais", fmtInt(p.pontos_totais), false],
              ["treinos no mês", String(p.treinos_mes), false],
              ["sequência atual", `${p.sequencia} ${p.sequencia === 1 ? "dia" : "dias"}`, true],
              ["min. de música", fmtInt(p.minutos_musica), false],
            ].map(([t, v, dest]) => (
              <Cartao key={String(t)} style={{ width: "48%", flexGrow: 1 }}>
                <Texto pequeno suave>{t as string}</Texto>
                <Texto negrito laranja={!!dest} style={{ fontSize: 24 }}>{v as string}</Texto>
              </Cartao>
            ))}
          </View>

          <Cartao>
            <Texto negrito style={{ fontSize: 18 }}>Atividade recente</Texto>
            {p.atividade.length ? p.atividade.map((a, i) => (
              <Linha key={i}>
                <Ionicons name={a.origem === "musica" ? "musical-notes" : "location"} size={18} color={a.origem === "musica" ? cor.laranja : cor.verde} />
                <View style={{ flex: 1 }}><Texto>{rotulo(a)}</Texto><Texto pequeno suave>{quando(a.quando)}</Texto></View>
                <Texto pequeno suave negrito>+{a.qtd} pts</Texto>
              </Linha>
            )) : <Texto suave>Sem atividade ainda.</Texto>}
            <Botao pequeno tipo="normal" texto="Ver histórico completo →" aoTocar={() => router.push("/historico")} />
          </Cartao>

          <Cartao>
            <Texto negrito style={{ fontSize: 18 }}>Meus grupos</Texto>
            {p.grupos.map((g) => (
              <Pressable key={g.id} onPress={() => router.push(`/grupo/${g.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: g.cor }} />
                <Texto negrito style={{ flex: 1 }}>{g.nome}</Texto>
                <Texto pequeno suave>{g.posicao ? `${g.posicao}º lugar` : "sem desafio"}</Texto>
              </Pressable>
            ))}
            <Botao pequeno tipo="normal" texto="Criar novo grupo" aoTocar={() => router.push("/grupo/novo")} />
          </Cartao>
        </>
      ) : null}

      <Botao tipo="normal" icone="help-circle" texto="Ajuda" aoTocar={() => router.push("/ajuda")} />
      <Botao tipo="normal" icone="server" texto="Endereço do servidor" aoTocar={() => router.push("/servidor")} />
      <Botao tipo="perigo" icone="log-out" texto="Sair da conta" aoTocar={sairDaConta} />
    </Tela>
  );
}
