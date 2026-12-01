import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Share, View } from "react-native";
import { useAviso } from "../../components/Aviso";
import { Avatar, Botao, Campo, Cartao, Erro, Linha, Opcoes, Tela, Texto } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { cor, CORES_GRUPO } from "../../lib/theme";
import type { Criterio, Grupo } from "../../lib/types";

const hoje = () => new Date().toISOString().slice(0, 10);

export default function CriarGrupo() {
  const router = useRouter();
  const avisar = useAviso();
  const { usuario } = useAuth();
  const [nome, setNome] = useState("");
  const [desc, setDesc] = useState("");
  const [cr, setCr] = useState(CORES_GRUPO[0]!);
  const [comDesafio, setComDesafio] = useState(true);
  const [criterio, setCriterio] = useState<Criterio>("checkins");
  const [dias, setDias] = useState("40");
  const [erro, setErro] = useState("");
  const [indo, setIndo] = useState(false);
  const [criado, setCriado] = useState<Grupo | null>(null);
  const [dest, setDest] = useState("");

  async function criar() {
    setErro("");
    if (nome.trim().length < 2) return setErro("Escolha um nome pro grupo (pelo menos 2 letras).");
    const d = Number(dias);
    if (comDesafio && (!Number.isInteger(d) || d < 1 || d > 365)) return setErro("Os dias do desafio precisam ser um número de 1 a 365.");
    setIndo(true);
    try {
      const g = await api<Grupo>("/grupos", { body: { nome: nome.trim(), descricao: desc.trim() || null, cor: cr, desafio: comDesafio ? { criterio, dias: d, inicio: hoje() } : null } });
      setCriado(g);
      avisar(`O grupo ${g.nome} foi criado! Agora chame seus amigos.`, "ok");
    } catch (e) { setErro((e as Error).message); }
    setIndo(false);
  }

  async function compartilhar(g: Grupo) {
    await Share.share({ message: `Entra no meu grupo ${g.nome} no GymTune! Código: ${g.codigo}` });
  }

  async function convidar(g: Grupo) {
    if (dest.trim().length < 3) return;
    try { setCriado(await api<Grupo>(`/grupos/${g.id}/convites`, { body: { destino: dest.trim() } })); setDest(""); avisar("Convite anotado!", "ok"); }
    catch (e) { avisar((e as Error).message, "err"); }
  }

  if (criado) {
    const g = criado;
    return (
      <Tela topo={false}>
        <Cartao destaque>
          <Texto negrito style={{ fontSize: 20 }}>{g.nome}</Texto>
          <Linha>{Array.from({ length: 5 }, (_, i) => {
            const m = g.membros[i];
            return m ? <View key={i} style={{ alignItems: "center", gap: 4 }}><Avatar iniciais={m.iniciais} cor={m.cor} tam={46} /><Texto pequeno suave>{m.id === usuario?.id ? "Você" : m.nome.split(" ")[0]}</Texto></View>
              : <View key={i} style={{ alignItems: "center", gap: 4 }}><View style={{ width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderStyle: "dashed", borderColor: cor.suave, alignItems: "center", justifyContent: "center" }}><Texto suave>+</Texto></View><Texto pequeno suave>Vaga</Texto></View>;
          })}</Linha>
          <Texto pequeno suave><Texto pequeno laranja negrito>{g.qtd_membros}</Texto> de 5 membros · precisa de pelo menos 3 pra começar o desafio {g.qtd_membros >= 3 ? "✓" : ""}</Texto>
        </Cartao>
        <Cartao>
          <Texto pequeno suave>Código do grupo</Texto>
          <Texto negrito style={{ fontSize: 28, letterSpacing: 2 }} laranja>{g.codigo}</Texto>
          <Texto pequeno suave>Mande pra quem vai entrar (em Grupos → Entrar com código).</Texto>
          <Botao texto="Compartilhar código" icone="share-social" aoTocar={() => compartilhar(g)} />
        </Cartao>
        <Cartao>
          <Campo rotulo="Convidar por e-mail" value={dest} onChangeText={setDest} autoCapitalize="none" keyboardType="email-address" placeholder="amigo@email.com" />
          <Botao pequeno tipo="normal" texto="Convidar" aoTocar={() => convidar(g)} desligado={dest.trim().length < 3} />
          {(g.convites ?? []).map((c, i) => <Linha key={i}><Texto style={{ flex: 1 }} pequeno>{c.destino}</Texto><Texto pequeno verde={c.status === "aceito"} style={c.status !== "aceito" ? { color: cor.amarelo } : undefined}>{c.status === "aceito" ? "Aceitou" : "Pendente"}</Texto></Linha>)}
        </Cartao>
        <Botao texto="Abrir grupo" aoTocar={() => router.replace(`/grupo/${g.id}`)} />
      </Tela>
    );
  }

  return (
    <Tela topo={false}>
      <Texto suave>Chame de 3 a 5 pessoas, convide seus amigos e comecem um desafio juntos.</Texto>
      <Campo rotulo="Nome do grupo" icone="people-outline" value={nome} onChangeText={setNome} maxLength={40} placeholder="Ex.: Bonde das 7h" />
      <Campo rotulo="Descrição (opcional)" icone="reorder-three-outline" value={desc} onChangeText={setDesc} maxLength={120} placeholder="Turma da musculação, às 7h." />
      <View style={{ gap: 6 }}>
        <Texto pequeno suave negrito>Cor do grupo</Texto>
        <Linha>{CORES_GRUPO.map((c) => (
          <Pressable key={c} onPress={() => setCr(c)} accessibilityLabel={`Cor ${c}`} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c, borderWidth: 3, borderColor: cr === c ? "#fff" : "transparent" }} />
        ))}</Linha>
      </View>
      <Pressable onPress={() => setComDesafio(!comDesafio)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }} accessibilityRole="checkbox" accessibilityState={{ checked: comDesafio }}>
        <Ionicons name={comDesafio ? "checkbox" : "square-outline"} size={24} color={comDesafio ? cor.laranja : cor.suave} />
        <Texto>Já começar com um desafio (opcional)</Texto>
      </Pressable>
      {comDesafio ? (
        <Cartao>
          <Texto pequeno suave negrito>Quem vence?</Texto>
          <Opcoes valor={criterio} aoMudar={setCriterio} opcoes={[{ v: "checkins", t: "Check-ins" }, { v: "pontos", t: "Pontos" }, { v: "minutos", t: "Minutos" }]} />
          <Texto pequeno suave negrito>Quantos dias?</Texto>
          <Opcoes valor={["7", "15", "30", "40"].includes(dias) ? dias : ""} aoMudar={setDias} opcoes={[7, 15, 30, 40].map((d) => ({ v: String(d), t: `${d}` }))} />
          <Campo rotulo="Ou escolha outro número de dias" value={dias} onChangeText={setDias} keyboardType="number-pad" maxLength={3} />
        </Cartao>
      ) : null}
      <Erro texto={erro} />
      <Botao texto="Criar grupo" aoTocar={criar} carregando={indo} />
    </Tela>
  );
}
