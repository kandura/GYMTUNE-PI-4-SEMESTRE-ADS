import { View } from "react-native";
import { cor } from "../lib/theme";

// A tela de verdade é escolhida pelo "porteiro" em _layout.tsx (login ou início).
export default function Index() {
  return <View style={{ flex: 1, backgroundColor: cor.fundo }} />;
}
