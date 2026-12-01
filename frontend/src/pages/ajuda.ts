import { mountShell, pageHead } from "../layout.js";

const { main } = await mountShell("ajuda");

// Dúvidas que quase todo mundo tem na primeira semana.
const FAQ: { p: string; r: string }[] = [
  { p: "A música não toca. O que eu faço?", r: "1) Vá na tela <b>Rádios</b> e clique em <b>Conectar</b> em um rádio que esteja Online. Sem isso a música fica bloqueada.<br/>2) Olhe a barrinha de música no canto da tela: se aparecer “Clique em tocar”, é só clicar no botão ▶ (o navegador às vezes pede isso).<br/>3) Confira o volume do celular e da barrinha.<br/>4) Se aparecer “Não consegui carregar essa rádio”, a internet pode ter falhado. Clique no ▶ pra tentar de novo." },
  { p: "Pra que serve conectar no rádio?", r: "É assim que o site sabe que você está de verdade na academia. Só quem está conectado escuta a música e ganha pontos de música." },
  { p: "Não consigo conectar pelo Bluetooth (iPhone)", r: "No iPhone (Safari) o Bluetooth do navegador não funciona. Sem problema: entre no <b>Wi-Fi da academia</b> ou use o <b>QR Code da recepção</b> na tela Rádios." },
  { p: "Como eu ganho pontos?", r: "De dois jeitos:<br/>• <b>+10 pts</b> a cada 15 minutos completos de música.<br/>• <b>+20 pts</b> pelo check-in do dia (só um por dia)." },
  { p: "Terminei de treinar. E agora?", r: "Vá em <b>Início</b> e clique em <b>Finalizar treino</b>. Só nesse momento os pontos de música vão pra sua conta. Se esquecer, o treino é cancelado quando você ficar 5 minutos sem conexão, e os pontos de música dele se perdem." },
  { p: "Por que meu treino foi cancelado?", r: "Porque a conexão com o rádio ficou fora por mais de 5 minutos (por exemplo, você saiu da academia sem finalizar). Da próxima vez, clique em Finalizar treino antes de ir embora." },
  { p: "Treinei só 10 minutos e não ganhei ponto de música", r: "Isso é normal. O ponto vem de 15 em 15 minutos completos. Com 14 minutos ainda não conta, com 30 você ganha +20 pts." },
  { p: "O que é check-in?", r: "É o jeito de marcar que você foi treinar hoje. Ele sai <b>sozinho</b> quando você conecta no rádio. Se preferir, use o QR Code da recepção. Vale +20 pts, uma vez por dia, e conta pros desafios." },
  { p: "Como crio um grupo com meus amigos?", r: "Vá em <b>Meus grupos</b> → <b>Criar novo grupo</b>, escolha o nome e o desafio (por exemplo, 40 dias). Depois copie o <b>código</b> ou o link e mande pros amigos. O grupo tem de 3 a 5 pessoas e o desafio só começa quando tiver pelo menos 3." },
  { p: "Meu amigo me mandou um código de grupo", r: "Vá em <b>Meus grupos</b> → <b>Entrar com código</b> e digite o código do jeitinho que ele mandou." },
  { p: "Como funciona o ranking?", r: "Ele soma os pontos de todo mundo do grupo e mostra quem está na frente na semana, no mês e no ano. Se empatar nos pontos, ganha quem tem mais check-ins." },
  { p: "Esqueci minha senha", r: "Por enquanto ainda não temos o “recuperar senha”. Peça ajuda na recepção da academia ou crie uma conta nova com outro e-mail." },
  { p: "Posso escolher a música que toca?", r: "Não. Cada rádio toca um estilo (eletrônica, rock, calminha...) e a academia é quem escolhe. Se quiser outro estilo, é só conectar em outro rádio." },
];

main.innerHTML = `${pageHead("Ajuda", "Dúvidas que todo mundo tem no começo. Clique na pergunta pra ver a resposta.")}
  <section class="card help-steps"><h2 class="display h20">Como usar em 3 passos</h2>
    <ol><li><b>Chegou na academia?</b> Vá em <a class="accent-link" href="radios.html">Rádios</a> e clique em Conectar.</li>
    <li><b>Treine ouvindo a música.</b> A cada 15 minutos você ganha +10 pts.</li>
    <li><b>Acabou?</b> Volte no <a class="accent-link" href="home.html">Início</a> e clique em Finalizar treino. Pronto, os pontos são seus!</li></ol></section>
  <section class="card faq">${FAQ.map((f) => `<details><summary>${f.p}</summary><p>${f.r}</p></details>`).join("")}</section>`;
