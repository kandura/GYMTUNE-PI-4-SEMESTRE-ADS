import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useAviso } from "../../components/Aviso";
import { PedirTexto } from "../../components/PedirTexto";
import { AvatarPilha, Barra, Botao, Cartao, Erro, Linha, Tela, Texto, Titulo } from "../../components/ui";
import { api } from "../../lib/api";
import { fmtInt } from "../../lib/format";
import { cor } from "../../lib/theme";
import type { Grupo } from "../../lib/types";
import { useCarregar } from "../../lib/useCarregar";

export function metrica(g: Grupo): string {
  const d = g.desafio, p = d?.minha_posicao;
  if (!d || !p) return "";
  const v = d.criterio === "pontos" ? `${fmtInt(p.pontos)} pts` : d.criterio === "minutos" ? `${fmtInt(p.minutos)} min` : `${p.checkins} check-ins`;
  return `${p.posicao}º lugar · ${v}`;
}

export default function Grupos() {
  const router = useRouter();
  const avisar = useAviso();
  const [entrar, setEntrar] = useState(false);
  const { dados, erro, recarregar } = useCarregar(() => api<{ grupos: Grupo[]; desafios_ativos: number }>("/grupos"));

  async function entrarComCodigo(codigo: string) {
    try {
      const g = await api<Grupo>("/grupos/entrar", { body: { codigo } });
      setEntrar(false);
      avisar(`Você entrou em ${g.nome}!`, "ok");
      await recarregar();
      router.push(`/grupo/${g.id}`);
    } catch (e) { avisar((e as Error).message, "err"); }
  }

  const n = dados?.grupos.length ?? 0;
  return (
    <Tela aoAtualizar={recarregar}>
      <Titulo sub={dados ? `Você participa de ${n} ${n === 1 ? "grupo" : "grupos"} · ${dados.desafios_ativos} ${dados.desafios_ativos === 1 ? "desafio ativo" : "desafios ativos"}` : ""}>Meus grupos</Titulo>
      <Linha>
        <View style={{ flex: 1 }}><Botao tipo="normal" texto="Entrar com código" aoTocar={() => setEntrar(true)} /></View>
        <View style={{ flex: 1 }}><Botao texto="+ Criar grupo" aoTocar={() => router.push("/grupo/novo")} /></View>
      </Linha>
      <Erro texto={erro} />

      {dados?.grupos.map((g) => {
        const d = g.desafio;
        return (
          <Cartao key={g.id} aoTocar={() => router.push(`/grupo/${g.id}`)}>
            <Linha><AvatarPilha membros={g.membros} tam={32} /><View style={{ flex: 1 }} />
              <Texto pequeno negrito laranja={g.papel === "admin"} suave={g.papel !== "admin"}>{g.papel === "admin" ? "Admin" : "Membro"}</Texto></Linha>
            <Texto negrito style={{ fontSize: 20 }}>{g.nome}</Texto>
            <Texto pequeno suave>{g.qtd_membros}/5 membros</Texto>
            {d ? (
              <View style={{ backgroundColor: cor.cardAlto, borderRadius: 14, padding: 12, gap: 6 }}>
                <Linha><Texto negrito style={{ flex: 1 }}>{d.titulo}</Texto><Texto pequeno suave>Dia {d.dia} de {d.dias}</Texto></Linha>
                <Barra fino valor={d.dia / d.dias} />
                <Texto pequeno suave>Vence: {d.criterio_label}</Texto>
              </View>
            ) : (
              <View style={{ backgroundColor: cor.cardAlto, borderRadius: 14, padding: 12 }}><Texto negrito>Sem desafio ativo</Texto>
                <Texto pequeno suave>{g.papel === "admin" ? "Abra o grupo pra criar um desafio." : "Quem criou o grupo ainda não começou um desafio."}</Texto></View>
            )}
            {d ? <Texto pequeno suave>Sua posição: <Texto pequeno negrito>{metrica(g)}</Texto></Texto> : null}
            <Texto laranja negrito pequeno>Abrir →</Texto>
          </Cartao>
        );
      })}

      {dados && n === 0 ? <Cartao><Texto negrito>Você ainda não está em nenhum grupo</Texto><Texto suave pequeno>Crie um ou entre com o código de um amigo!</Texto></Cartao> : null}

      <PedirTexto aberto={entrar} titulo="Entrar em um grupo" texto="Digite o código que seu amigo te mandou." exemplo="SQUAD-4F7A" botao="Entrar" aoFechar={() => setEntrar(false)} aoEnviar={entrarComCodigo} />
    </Tela>
  );
}
