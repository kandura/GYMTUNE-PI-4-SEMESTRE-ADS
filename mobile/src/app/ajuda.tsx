import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Cartao, Tela, Texto } from "../components/ui";
import { cor } from "../lib/theme";

// Dúvidas que quase todo mundo tem na primeira semana. (Texto simples, sem formatação.)
const FAQ: { p: string; r: string }[] = [
  { p: "A música não toca. O que eu faço?", r: "1) Vá na tela Rádios e toque em Conectar em um rádio que esteja Online. Sem isso a música fica bloqueada.\n2) Olhe a barrinha de música embaixo da tela: se aparecer erro, toque no ▶ pra tentar de novo.\n3) Confira o volume do celular (e se ele não está no silencioso) e o volume da barrinha.\n4) Se aparecer “Não consegui carregar essa rádio”, a internet pode ter falhado." },
  { p: "Pra que serve conectar no rádio?", r: "É assim que o app sabe que você está de verdade na academia. Só quem está conectado escuta a música e ganha pontos de música." },
  { p: "O app diz que não consegue falar com o servidor", r: "O servidor precisa estar ligado no PC (iniciar.bat) e o celular precisa estar no mesmo Wi-Fi. Depois, vá em Perfil → Endereço do servidor (ou na tela de entrar) e coloque o IP do PC, ex.: 192.168.0.15:8000. Se o Windows perguntar sobre o Firewall, clique em Permitir." },
  { p: "Como eu ganho pontos?", r: "De dois jeitos:\n• +10 pts a cada 15 minutos completos de música.\n• +20 pts pelo check-in do dia (só um por dia)." },
  { p: "Terminei de treinar. E agora?", r: "Vá em Início e toque em Finalizar treino. Só nesse momento os pontos de música vão pra sua conta. Se esquecer, o treino é cancelado quando você ficar 5 minutos sem conexão, e os pontos de música dele se perdem." },
  { p: "Por que meu treino foi cancelado?", r: "Porque a conexão com o rádio ficou fora por mais de 5 minutos (por exemplo, você saiu da academia sem finalizar). Da próxima vez, toque em Finalizar treino antes de ir embora." },
  { p: "Treinei só 10 minutos e não ganhei ponto de música", r: "Isso é normal. O ponto vem de 15 em 15 minutos completos. Com 14 minutos ainda não conta, com 30 você ganha +20 pts." },
  { p: "O que é check-in?", r: "É o jeito de marcar que você foi treinar hoje. Ele sai sozinho quando você conecta no rádio. Se preferir, use o QR Code da recepção (tela Rádios → Usar QR Code). Vale +20 pts, uma vez por dia, e conta pros desafios." },
  { p: "Como crio um grupo com meus amigos?", r: "Vá em Grupos → Criar grupo, escolha o nome e o desafio (por exemplo, 40 dias). Depois compartilhe o código e mande pros amigos. O grupo tem de 3 a 5 pessoas e o desafio só começa quando tiver pelo menos 3." },
  { p: "Meu amigo me mandou um código de grupo", r: "Vá em Grupos → Entrar com código e digite o código do jeitinho que ele mandou." },
  { p: "Como funciona o ranking?", r: "Ele soma os pontos de todo mundo do grupo e mostra quem está na frente na semana, no mês e no ano. Se empatar nos pontos, ganha quem tem mais check-ins." },
  { p: "Esqueci minha senha", r: "Por enquanto ainda não temos o “recuperar senha”. Peça ajuda na recepção da academia ou crie uma conta nova com outro e-mail." },
  { p: "Posso escolher a música que toca?", r: "Não. Cada rádio toca um estilo (eletrônica, rock, calminha...) e a academia é quem escolhe. Se quiser outro estilo, é só conectar em outro rádio." },
];

export default function Ajuda() {
  const [aberta, setAberta] = useState<number | null>(null);
  return (
    <Tela topo={false}>
      <Texto suave>Dúvidas que todo mundo tem no começo. Toque na pergunta pra ver a resposta.</Texto>
      <Cartao>
        <Texto negrito style={{ fontSize: 18 }}>Como usar em 3 passos</Texto>
        <Texto suave>1. Chegou na academia? Vá em <Texto negrito>Rádios</Texto> e toque em Conectar.{"\n"}2. Treine ouvindo a música. A cada 15 minutos você ganha +10 pts.{"\n"}3. Acabou? Volte no <Texto negrito>Início</Texto> e toque em Finalizar treino. Pronto, os pontos são seus!</Texto>
      </Cartao>
      <Cartao style={{ gap: 0, paddingVertical: 4 }}>
        {FAQ.map((f, i) => (
          <Pressable key={i} onPress={() => setAberta(aberta === i ? null : i)} style={{ paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: cor.borda }} accessibilityRole="button">
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Texto negrito style={{ flex: 1 }}>{f.p}</Texto>
              <Ionicons name={aberta === i ? "chevron-up" : "chevron-down"} size={18} color={cor.suave} />
            </View>
            {aberta === i ? <Texto suave style={{ marginTop: 8, lineHeight: 21 }}>{f.r}</Texto> : null}
          </Pressable>
        ))}
      </Cartao>
    </Tela>
  );
}
