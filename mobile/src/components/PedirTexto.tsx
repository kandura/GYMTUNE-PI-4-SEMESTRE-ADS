import { type ReactNode, useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, View } from "react-native";
import { cor, raio } from "../lib/theme";
import { Botao, Campo, Texto } from "./ui";

/** Janelinha pra digitar uma coisa só (ex.: código do grupo). */
export function PedirTexto({ aberto, titulo, texto, exemplo, botao, aoFechar, aoEnviar, extra }: {
  aberto: boolean; titulo: string; texto: string; exemplo: string; botao: string; aoFechar: () => void; aoEnviar: (v: string) => Promise<void>; extra?: ReactNode;
}) {
  const [v, setV] = useState("");
  const [indo, setIndo] = useState(false);
  useEffect(() => { if (aberto) setV(""); }, [aberto]);
  return (
    <Modal visible={aberto} transparent animationType="fade" onRequestClose={aoFechar}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: "#000A", justifyContent: "center", padding: 20 }}>
        <View style={{ backgroundColor: cor.card, borderRadius: raio.lg, padding: 18, gap: 12, borderWidth: 1, borderColor: cor.borda }}>
          <Texto negrito style={{ fontSize: 20 }}>{titulo}</Texto>
          <Texto suave pequeno>{texto}</Texto>
          <Campo rotulo="Código" value={v} onChangeText={setV} autoCapitalize="characters" autoCorrect={false} placeholder={exemplo} />
          {extra}
          <Botao texto={botao} carregando={indo} desligado={!v.trim()} aoTocar={async () => { setIndo(true); try { await aoEnviar(v.trim()); } finally { setIndo(false); } }} />
          <Botao texto="Cancelar" tipo="normal" aoTocar={aoFechar} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
