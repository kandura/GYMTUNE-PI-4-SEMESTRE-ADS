import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useAviso } from "../components/Aviso";
import { Botao, Campo, Cartao, Tela, Texto } from "../components/ui";
import { limparEndereco, sessao, SERVIDOR_PADRAO } from "../lib/api";

export default function Servidor() {
  const router = useRouter();
  const avisar = useAviso();
  const [fim, setFim] = useState(sessao.servidor);
  const [testando, setTestando] = useState(false);

  async function testar() {
    const url = limparEndereco(fim);
    setTestando(true);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 6000);
      const r = await fetch(`${url}/api/saude`, { signal: ctrl.signal });
      clearTimeout(t);
      if (!r.ok) throw new Error();
      await sessao.trocarServidor(url);
      setFim(url);
      avisar("Deu certo! O app achou o servidor. ✅", "ok");
      router.back();
    } catch {
      avisar("Não achei o servidor nesse endereço. Confira o IP, se o servidor está ligado e se o celular está no mesmo Wi-Fi do PC.", "err");
    }
    setTestando(false);
  }

  return (
    <Tela topo={false} comPlayer={false}>
      <Cartao>
        <Texto negrito>Onde está o servidor do GymTune?</Texto>
        <Texto suave pequeno>É o programa que você roda no PC (o <Texto negrito pequeno>iniciar.bat</Texto>). O celular precisa saber o endereço dele.</Texto>
        <View style={{ gap: 4 }}>
          <Texto pequeno suave>• Celular de verdade: use o IP do seu PC, ex.: <Texto pequeno negrito>192.168.0.15:8000</Texto> (descubra com <Texto pequeno negrito>ipconfig</Texto> no Windows). O celular e o PC precisam estar no mesmo Wi-Fi.</Texto>
          <Texto pequeno suave>• Emulador do Android Studio: <Texto pequeno negrito>10.0.2.2:8000</Texto></Texto>
          <Texto pequeno suave>• Simulador do iPhone ou navegador: <Texto pequeno negrito>localhost:8000</Texto></Texto>
        </View>
      </Cartao>
      <Campo rotulo="Endereço do servidor" icone="server-outline" value={fim} onChangeText={setFim} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="192.168.0.15:8000" />
      <Botao texto="Testar e salvar" aoTocar={testar} carregando={testando} />
      <Botao texto="Voltar pro endereço padrão" tipo="normal" aoTocar={() => setFim(SERVIDOR_PADRAO)} />
    </Tela>
  );
}
