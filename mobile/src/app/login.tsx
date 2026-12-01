import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAviso } from "../components/Aviso";
import { Botao, Campo, Erro, Texto } from "../components/ui";
import { api, sessao } from "../lib/api";
import { useAuth } from "../lib/auth";
import { cor } from "../lib/theme";
import type { Usuario } from "../lib/types";

export default function Login() {
  const { entrar } = useAuth();
  const avisar = useAviso();
  const router = useRouter();
  const ins = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [indo, setIndo] = useState(false);

  async function enviar() {
    setErro(""); setIndo(true);
    try {
      const r = await api<{ token: string; usuario: Usuario }>("/auth/login", { body: { email: email.trim(), senha } });
      await entrar(r.token, r.usuario);
    } catch (e) { setErro((e as Error).message); }
    setIndo(false);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: cor.fundo }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: ins.top + 40, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: "center", gap: 6, marginBottom: 12 }}>
          <Text style={{ fontSize: 40, fontWeight: "900", color: cor.texto }}>Gym<Text style={{ color: cor.laranja }}>Tune</Text></Text>
          <Texto suave>Treine ouvindo música e ganhe pontos com os amigos.</Texto>
        </View>
        <Campo rotulo="E-mail" icone="mail-outline" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} placeholder="voce@email.com" />
        <Campo rotulo="Senha" icone="lock-closed-outline" value={senha} onChangeText={setSenha} olho placeholder="Sua senha" />
        <Erro texto={erro} />
        <Botao texto="Entrar" aoTocar={enviar} carregando={indo} desligado={!email || !senha} />
        <Pressable onPress={() => avisar("Ainda não temos recuperar senha. Peça ajuda na recepção da academia ou crie uma conta nova.")}>
          <Texto suave pequeno style={{ textAlign: "center" }}>Esqueci minha senha</Texto>
        </Pressable>
        <Botao texto="Usar conta de teste (Marina)" tipo="normal" aoTocar={() => { setEmail("marina@gymtune.app"); setSenha("senha12345"); }} />
        <Link href="/cadastro" asChild><Pressable><Texto style={{ textAlign: "center" }}>Ainda não tem conta? <Texto laranja negrito>Criar conta</Texto></Texto></Pressable></Link>
        <Pressable onPress={() => router.push("/servidor")} style={{ marginTop: 16 }}>
          <Texto suave pequeno style={{ textAlign: "center" }}>Servidor: {sessao.servidor}{"\n"}<Texto laranja pequeno negrito>Mudar endereço do servidor</Texto></Texto>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
