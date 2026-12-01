import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import type { ColorValue } from "react-native";
import { cor } from "../../lib/theme";

type Nome = keyof typeof Ionicons.glyphMap;
const aba = (titulo: string, icone: Nome) => ({
  title: titulo,
  tabBarIcon: ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={icone} size={size} color={color as string} />,
});

export default function Abas() {
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: cor.laranja, tabBarInactiveTintColor: cor.suave,
      tabBarStyle: { backgroundColor: cor.card, borderTopColor: cor.borda }, sceneStyle: { backgroundColor: cor.fundo },
    }}>
      <Tabs.Screen name="inicio" options={aba("Início", "home")} />
      <Tabs.Screen name="radios" options={aba("Rádios", "radio")} />
      <Tabs.Screen name="ranking" options={aba("Ranking", "trophy")} />
      <Tabs.Screen name="grupos" options={aba("Grupos", "people")} />
      <Tabs.Screen name="perfil" options={aba("Perfil", "person")} />
    </Tabs>
  );
}
