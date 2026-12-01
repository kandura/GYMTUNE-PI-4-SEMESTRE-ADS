import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef, useState } from "react";
import { Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cor } from "../lib/theme";
import { Botao, Campo, Texto } from "./ui";

/** Janela pra fazer check-in: lê o QR Code da recepção com a câmera ou aceita o código digitado. */
export function ScannerQr({ aberto, aoFechar, aoLer }: { aberto: boolean; aoFechar: () => void; aoLer: (codigo: string) => Promise<void> }) {
  const ins = useSafeAreaInsets();
  const [perm, pedir] = useCameraPermissions();
  const [digitado, setDigitado] = useState("");
  const [usandoCamera, setUsandoCamera] = useState(true);
  const lendo = useRef(false);

  async function enviar(codigo: string) {
    if (lendo.current || !codigo.trim()) return;
    lendo.current = true;
    try { await aoLer(codigo.trim()); } finally { lendo.current = false; }
  }

  return (
    <Modal visible={aberto} animationType="slide" onRequestClose={aoFechar}>
      <View style={{ flex: 1, backgroundColor: cor.fundo, padding: 20, paddingTop: ins.top + 16, gap: 14 }}>
        <Texto negrito style={{ fontSize: 22 }}>Check-in com QR Code</Texto>
        <Texto suave>Aponte a câmera pro QR Code da recepção. Se preferir, digite o código que está escrito embaixo dele.</Texto>

        {usandoCamera ? (
          perm?.granted ? (
            <View style={{ height: 300, borderRadius: 20, overflow: "hidden", borderWidth: 2, borderColor: cor.laranja }}>
              <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={(r) => { void enviar(r.data); }} />
            </View>
          ) : (
            <View style={{ gap: 10, backgroundColor: cor.card, borderRadius: 16, padding: 16 }}>
              <Texto suave>{perm && !perm.canAskAgain ? "A câmera está bloqueada. Libere nas configurações do celular ou digite o código abaixo." : "O app precisa da câmera só pra ler o QR Code."}</Texto>
              {perm?.canAskAgain !== false ? <Botao pequeno texto="Liberar câmera" aoTocar={() => { void pedir(); }} /> : null}
            </View>
          )
        ) : null}

        <Pressable onPress={() => setUsandoCamera(!usandoCamera)}>
          <Texto laranja negrito pequeno>{usandoCamera ? "Esconder a câmera" : "Usar a câmera"}</Texto>
        </Pressable>

        <Campo rotulo="Ou digite o código" icone="keypad-outline" value={digitado} onChangeText={setDigitado} autoCapitalize="characters" autoCorrect={false} placeholder="GYMTUNE-RITMO-CENTRO" />
        <Botao texto="Fazer check-in" aoTocar={() => enviar(digitado)} desligado={!digitado.trim()} />
        <Botao texto="Fechar" tipo="normal" aoTocar={aoFechar} />
      </View>
    </Modal>
  );
}
