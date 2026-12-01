import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Botao, Campo, Erro, Texto } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { mascaraCpf } from "../lib/format";
import { cor } from "../lib/theme";
import type { Usuario } from "../lib/types";

export default function Cadastro() {
  const { entrar } = useAuth();
  const [f, setF] = useState({ nome: "", email: "", cpf: "", senha: "", endereco: "" });
  const [lgpd, setLgpd] = useState(false);
  const [erro, setErro] = useState("");
  const [indo, setIndo] = useState(false);
  const mudar = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: k === "cpf" ? mascaraCpf(v) : v }));

  async function criar() {
    setErro("");
    if (f.nome.trim().split(/\s+/).length < 2) return setErro("Coloque seu nome e sobrenome, por favor.");
    if (f.senha.length < 8) return setErro("Sua senha precisa ter pelo menos 8 caracteres.");
    if (!lgpd) return setErro("Marque a caixinha dos Termos pra continuar.");
    setIndo(true);
    try {
      const r = await api<{ token: string; usuario: Usuario }>("/auth/register", {
        body: { nome: f.nome.trim(), email: f.email.trim(), cpf: f.cpf.trim(), senha: f.senha, endereco: f.endereco.trim(), lgpd: true },
      });
      await entrar(r.token, r.usuario);
    } catch (e) { setErro((e as Error).message); }
    setIndo(false);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: cor.fundo }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Texto suave>Crie sua conta rapidinho pra começar a treinar com música e pontos.</Texto>
        <Campo rotulo="Nome completo" icone="person-outline" value={f.nome} onChangeText={mudar("nome")} placeholder="Marina Souza" autoCapitalize="words" />
        <Campo rotulo="E-mail" icone="mail-outline" value={f.email} onChangeText={mudar("email")} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} placeholder="voce@email.com" />
        <Campo rotulo="CPF" icone="card-outline" value={f.cpf} onChangeText={mudar("cpf")} keyboardType="number-pad" placeholder="000.000.000-00" />
        <Campo rotulo="Endereço" icone="location-outline" value={f.endereco} onChangeText={mudar("endereco")} placeholder="Rua, número, cidade" />
        <Campo rotulo="Senha (mín. 8 caracteres)" icone="lock-closed-outline" value={f.senha} onChangeText={mudar("senha")} olho />
        <Pressable onPress={() => setLgpd(!lgpd)} style={{ flexDirection: "row", gap: 10, alignItems: "center" }} accessibilityRole="checkbox" accessibilityState={{ checked: lgpd }}>
          <Ionicons name={lgpd ? "checkbox" : "square-outline"} size={24} color={lgpd ? cor.laranja : cor.suave} />
          <View style={{ flex: 1 }}><Texto pequeno suave>Li e aceito os Termos de uso e a política de privacidade (LGPD).</Texto></View>
        </Pressable>
        <Erro texto={erro} />
        <Botao texto="Criar conta" aoTocar={criar} carregando={indo} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
