import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AvisoProvider } from "../components/Aviso";
import { AuthProvider, useAuth } from "../lib/auth";
import { PlayerProvider, usePlayer } from "../lib/player";
import { cor } from "../lib/theme";

const TELAS_ABERTAS = ["login", "cadastro", "servidor"];

function Porteiro() {
  const { pronto, usuario } = useAuth();
  const { limpar, recarregar } = usePlayer();
  const segmentos = useSegments();
  const router = useRouter();
  const primeira = segmentos[0] as string | undefined;

  // Sem login -> tela de entrar. Com login -> tela inicial.
  useEffect(() => {
    if (!pronto) return;
    const aberta = !primeira || TELAS_ABERTAS.includes(primeira);
    if (!usuario && !TELAS_ABERTAS.includes(primeira ?? "")) router.replace("/login");
    else if (usuario && (primeira === "login" || primeira === "cadastro" || !primeira)) router.replace("/inicio");
    void aberta;
  }, [pronto, usuario, primeira, router]);

  // Ao entrar, carrega o treino; ao sair, limpa tudo (e a música para).
  useEffect(() => {
    if (usuario) recarregar().catch(() => undefined);
    else limpar();
  }, [usuario, recarregar, limpar]);

  if (!pronto) {
    return <View style={{ flex: 1, backgroundColor: cor.fundo, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={cor.laranja} size="large" /></View>;
  }
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: cor.fundo }, headerTintColor: cor.texto, headerTitleStyle: { fontWeight: "700" }, contentStyle: { backgroundColor: cor.fundo }, headerShadowVisible: false }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="cadastro" options={{ title: "Criar conta" }} />
      <Stack.Screen name="servidor" options={{ title: "Endereço do servidor" }} />
      <Stack.Screen name="historico" options={{ title: "Histórico" }} />
      <Stack.Screen name="ajuda" options={{ title: "Ajuda" }} />
      <Stack.Screen name="grupo/novo" options={{ title: "Criar grupo" }} />
      <Stack.Screen name="grupo/[id]" options={{ title: "Grupo" }} />
    </Stack>
  );
}

export default function Raiz() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider>
        <AvisoProvider>
          <PlayerProvider>
            <Porteiro />
          </PlayerProvider>
        </AvisoProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
