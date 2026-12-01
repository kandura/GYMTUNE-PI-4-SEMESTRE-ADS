import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useAviso } from "../../components/Aviso";
import { Avatar, AvatarPilha, Barra, Botao, Cartao, Erro, Linha, Opcoes, Pilula, Tela, Texto, Titulo } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { fmtInt, maiuscula, mmss } from "../../lib/format";
import { usePlayer } from "../../lib/player";
import { cor } from "../../lib/theme";
import type { CheckinHoje, Grupo, Periodo, RankingResp } from "../../lib/types";
import { useCarregar } from "../../lib/useCarregar";

const K_GUIA = "gt-guia-fechado";

export default function Inicio() {
  const { usuario } = useAuth();
  const { sessao, recebidoEm, recarregar: recarregarSessao, definirSessao } = usePlayer();
  const router = useRouter();
  const avisar = useAviso();
  const [periodo, setPeriodo] = useState<Periodo>("semana");
  const [guia, setGuia] = useState(false);
  const [agora, setAgora] = useState(Date.now());
  const [finalizando, setFinalizando] = useState(false);
  const [ultimoBloco, setUltimoBloco] = useState(0);

  const { dados, erro, recarregar } = useCarregar(async () => {
    const [checkin, semana, rank, g] = await Promise.all([
      api<CheckinHoje>("/checkin/hoje"),
      api<{ total: number; musica: number; checkin: number }>("/pontos/semana"),
      api<RankingResp>(`/ranking?periodo=${periodo}`),
      api<{ grupos: Grupo[] }>("/grupos"),
      recarregarSessao(),
    ]);
    return { checkin, semana, rank, grupos: g.grupos };
  });

  useEffect(() => { void AsyncStorage.getItem(K_GUIA).then((v) => setGuia(!v)); }, []);
  useEffect(() => { const id = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(id); }, []);
  useEffect(() => { void recarregar(); }, [periodo, recarregar]);

  // Cronômetro: o servidor diz quantos segundos já tem; o resto a gente conta aqui.
  const s = sessao;
  const total = s ? s.segundos + (s.conectado ? (agora - recebidoEm) / 1000 : 0) : 0;
  const blocos = s ? Math.floor(total / s.bloco_segundos) : 0;
  const dentro = s ? total - blocos * s.bloco_segundos : 0;
  useEffect(() => {
    if (!s) { setUltimoBloco(0); return; }
    if (blocos > ultimoBloco) {
      if (ultimoBloco > 0 || s.segundos < s.bloco_segundos) avisar(`Mais 15 minutos! +${s.pontos_por_bloco} pts guardados 🎉`, "ok");
      setUltimoBloco(blocos);
    }
  }, [blocos]); // eslint-disable-line react-hooks/exhaustive-deps

  async function finalizar() {
    setFinalizando(true);
    try {
      const r = await api<{ minutos: number; blocos: number; pontos: number }>("/sessao/finalizar", { method: "POST", body: {} });
      avisar(r.pontos ? `Treino finalizado! Você ganhou +${r.pontos} pts 🎉` : "Treino finalizado! Como foi menos de 15 min, não deu ponto de música dessa vez. Na próxima!", r.pontos ? "ok" : "");
      definirSessao(null);
      await recarregar();
    } catch (e) { avisar((e as Error).message, "err"); }
    setFinalizando(false);
  }

  async function fecharGuia() { await AsyncStorage.setItem(K_GUIA, "1"); setGuia(false); }

  if (!usuario) return null;
  const hoje = maiuscula(new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }));
  const g = dados?.grupos.find((x) => x.desafio) ?? dados?.grupos[0];
  const d = g?.desafio;
  const pos = d?.minha_posicao;
  const unidade = d?.criterio === "pontos" ? "pts" : d?.criterio === "minutos" ? "min" : "check-ins";
  const valor = pos ? (d!.criterio === "pontos" ? pos.pontos : d!.criterio === "minutos" ? pos.minutos : pos.checkins) : 0;
  let linhas = dados?.rank.linhas.slice(0, 4) ?? [];
  const eu = dados?.rank.linhas.find((l) => l.voce);
  if (eu && !linhas.includes(eu)) linhas = [...(dados?.rank.linhas.slice(0, 3) ?? []), eu];

  return (
    <Tela aoAtualizar={recarregar}>
      <Titulo sub={`${hoje} · ${usuario.academia ?? ""} — ${usuario.unidade ?? ""}`} direita={<Avatar iniciais={usuario.iniciais} cor={usuario.cor} tam={44} />}>
        Bom treino, {usuario.primeiro_nome}
      </Titulo>
      <Erro texto={erro} />

      {guia ? (
        <Cartao destaque>
          <Texto negrito>Primeira vez por aqui? 👋</Texto>
          <Texto pequeno suave>1. Vá em <Texto pequeno negrito>Rádios</Texto> e conecte em um rádio da academia.{"\n"}2. Treine ouvindo a música (+10 pts a cada 15 min).{"\n"}3. Quando acabar, toque em <Texto pequeno negrito>Finalizar treino</Texto>.</Texto>
          <Linha>
            <Botao pequeno texto="Ir pros rádios" aoTocar={() => router.push("/radios")} />
            <Botao pequeno tipo="normal" texto="Dúvidas" aoTocar={() => router.push("/ajuda")} />
            <Botao pequeno tipo="normal" texto="Fechar" aoTocar={fecharGuia} />
          </Linha>
        </Cartao>
      ) : null}

      {s?.conectado ? (
        <Cartao style={{ borderColor: cor.verde + "66" }}>
          <Linha><Ionicons name="musical-notes" size={22} color={cor.verde} />
            <View style={{ flex: 1 }}><Texto negrito>Conectado no rádio {s.radio.nome}</Texto>
              <Texto pequeno suave>Estilo: {s.radio.estilo} · {s.tipo_conexao === "bluetooth" ? "via Bluetooth" : "via Wi-Fi da academia"} · música liberada</Texto></View>
            <Pilula texto="Online" tipo="ok" /></Linha>
          <Texto pequeno suave>Tocando agora</Texto>
          <Texto negrito>{s.radio.artista ?? ""} — {s.radio.faixa ?? ""}</Texto>
        </Cartao>
      ) : (
        <Cartao>
          <Linha><Ionicons name="lock-closed" size={22} color={cor.suave} />
            <View style={{ flex: 1 }}><Texto negrito>Música bloqueada 🔒</Texto>
              <Texto pequeno suave>{s ? "A conexão caiu. Conecte no rádio de novo pra continuar." : "Conecte em um rádio da academia pra liberar a música."}</Texto></View></Linha>
          <Botao pequeno texto="Conectar no rádio" aoTocar={() => router.push("/radios")} />
        </Cartao>
      )}

      <Cartao>
        <Linha><Texto negrito style={{ flex: 1 }}>Seu treino</Texto>
          {s ? <Pilula texto={s.conectado ? "Treinando" : "Pausado"} tipo={s.conectado ? "ao-vivo" : "aviso"} /> : <Pilula texto="Sem treino" tipo="off" />}</Linha>
        {s ? (
          <>
            <Linha><Texto style={{ fontSize: 44, fontWeight: "800" }}>{mmss(dentro)}</Texto><Texto suave>de 15:00</Texto></Linha>
            <Texto pequeno suave>Faltam {mmss(s.bloco_segundos - dentro).replace(/^0/, "")} pra ganhar mais +{s.pontos_por_bloco} pts</Texto>
            <Barra valor={dentro / s.bloco_segundos} />
            <Texto pequeno suave>{blocos * s.pontos_por_bloco} pts guardados · você recebe quando tocar em Finalizar treino</Texto>
            <Botao texto="Finalizar treino" aoTocar={finalizar} carregando={finalizando} icone="flag" />
          </>
        ) : (
          <>
            <Texto suave>Você ainda não começou a treinar. O treino começa sozinho quando você conecta em um rádio.</Texto>
            <Botao texto="Escolher um rádio" aoTocar={() => router.push("/radios")} />
          </>
        )}
      </Cartao>

      <Cartao>
        {dados?.checkin.feito ? (
          <>
            <Linha><Ionicons name="checkmark-circle" size={26} color={cor.verde} />
              <View style={{ flex: 1 }}><Texto negrito>Check-in de hoje confirmado</Texto><Texto pequeno suave>{dados.checkin.hora} · {dados.checkin.metodo}</Texto></View>
              <Texto verde negrito>+{dados.checkin.pontos} pts</Texto></Linha>
            <Texto pequeno suave>Sequência: {dados.checkin.sequencia} {dados.checkin.sequencia === 1 ? "dia" : "dias"}</Texto>
          </>
        ) : (
          <>
            <Linha><Ionicons name="location" size={26} color={cor.suave} />
              <View style={{ flex: 1 }}><Texto negrito>Você ainda não fez o check-in de hoje</Texto><Texto pequeno suave>Conecte em um rádio ou use o QR Code da recepção.</Texto></View></Linha>
            <Botao pequeno texto="Fazer check-in" aoTocar={() => router.push("/radios")} />
          </>
        )}
      </Cartao>

      <Cartao>
        <Texto pequeno suave>Seus pontos na semana</Texto>
        <Texto style={{ fontSize: 36, fontWeight: "800" }}>{fmtInt(dados?.semana.total ?? 0)} pts</Texto>
        <Linha>
          <View style={{ flex: 1, backgroundColor: cor.cardAlto, borderRadius: 12, padding: 12 }}><Texto pequeno suave>Música</Texto><Texto negrito>{fmtInt(dados?.semana.musica ?? 0)} pts</Texto></View>
          <View style={{ flex: 1, backgroundColor: cor.cardAlto, borderRadius: 12, padding: 12 }}><Texto pequeno suave>Check-ins</Texto><Texto negrito>{fmtInt(dados?.semana.checkin ?? 0)} pts</Texto></View>
        </Linha>
      </Cartao>

      <Cartao>
        <Texto negrito style={{ fontSize: 18 }}>Ranking geral</Texto>
        <Texto pequeno suave>{usuario.academia ?? ""} · atualizado agora</Texto>
        <Opcoes valor={periodo} aoMudar={setPeriodo} opcoes={[{ v: "semana", t: "Semana" }, { v: "mes", t: "Mês" }, { v: "ano", t: "Ano" }]} />
        {linhas.length ? linhas.map((l) => (
          <Linha key={`${l.posicao}-${l.usuario_id}`}>
            <Texto negrito laranja={l.posicao === 1 || !!l.voce} suave={!(l.posicao === 1 || l.voce)} style={{ width: 22 }}>{l.posicao}</Texto>
            <Avatar iniciais={l.iniciais ?? "?"} cor={l.cor ?? "#888"} tam={36} destaque={!!l.voce} />
            <View style={{ flex: 1 }}><Texto negrito>{l.voce ? "Você" : l.nome}</Texto><Texto pequeno suave>{l.checkins} check-ins · {fmtInt(l.minutos ?? 0)} min</Texto></View>
            <Texto negrito laranja={!!l.voce}>{fmtInt(l.pontos)}</Texto>
          </Linha>
        )) : <Texto suave>Ninguém pontuou ainda nesse período.</Texto>}
      </Cartao>

      <Cartao>
        {!g ? (
          <>
            <Texto pequeno suave>Meu grupo</Texto><Texto negrito style={{ fontSize: 20 }}>Sem grupo ainda</Texto>
            <Texto suave>Chame de 3 a 5 amigos, montem um grupo e comecem um desafio!</Texto>
            <Botao texto="Criar grupo" aoTocar={() => router.push("/grupo/novo")} />
          </>
        ) : (
          <>
            <Linha><View style={{ flex: 1 }}><Texto pequeno suave>Meu grupo</Texto><Texto negrito style={{ fontSize: 20 }}>{g.nome}</Texto></View><AvatarPilha membros={g.membros} /></Linha>
            {d ? (
              <View style={{ backgroundColor: cor.cardAlto, borderRadius: 14, padding: 12, gap: 6 }}>
                <Linha><Texto negrito style={{ flex: 1 }}>{d.titulo}</Texto><Texto pequeno suave>{d.criterio_label}</Texto></Linha>
                <Texto style={{ fontSize: 22, fontWeight: "800" }}>Dia <Texto laranja negrito style={{ fontSize: 22 }}>{d.dia}</Texto> de {d.dias}</Texto>
                <Barra fino valor={d.dia / d.dias} />
                <Texto pequeno suave>{d.restantes} dias restantes</Texto>
              </View>
            ) : (
              <View style={{ backgroundColor: cor.cardAlto, borderRadius: 14, padding: 12 }}><Texto negrito>Sem desafio ativo</Texto><Texto pequeno suave>Ninguém começou um desafio ainda. Que tal criar um?</Texto></View>
            )}
            {d ? <Texto negrito>Sua posição: {pos?.posicao ?? "–"}º lugar · {fmtInt(valor)} {unidade} {pos?.posicao === 1 ? "🔥" : ""}</Texto> : null}
            <Botao texto="Ver desafio →" aoTocar={() => router.push(`/grupo/${g.id}`)} />
          </>
        )}
      </Cartao>
    </Tela>
  );
}
