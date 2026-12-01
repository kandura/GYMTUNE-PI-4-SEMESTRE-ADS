# GymTune — App de celular (Expo / React Native)

É o mesmo GymTune do site, mas como aplicativo: login, cadastro, início (treino e check-in), rádios com música, ranking, grupos e desafios, histórico, perfil e ajuda.
O app **não tem banco próprio**: ele conversa com o mesmo servidor (FastAPI + PostgreSQL) do site. Então primeiro o servidor precisa estar ligado.

## O que você precisa
1. O **servidor do GymTune ligado** no PC (dois cliques em `iniciar.bat` na pasta principal). Deixe a janela aberta.
2. **Node.js LTS** instalado no PC: https://nodejs.org (instala só clicando em "Next").
3. No celular, o app **Expo Go** (Play Store ou App Store, é grátis).
4. **Celular e PC no mesmo Wi-Fi.**

## Passo a passo (Windows)
1. Abra o terminal na pasta `mobile` (no VS Code: *Terminal → New Terminal* e digite `cd mobile`).
2. Instale as dependências (só na primeira vez, demora uns minutos):
   ```
   npm install
   ```
3. Ligue o app:
   ```
   npx expo start
   ```
4. Vai aparecer um **QR Code** no terminal. Abra o **Expo Go** no celular e escaneie (no iPhone, use a câmera normal).
5. Na tela de entrada, toque em **Mudar endereço do servidor** e coloque o **IP do seu PC**:
   - No Windows, abra o *Prompt de Comando* e digite `ipconfig`. Procure **Endereço IPv4** (algo como `192.168.0.15`).
   - Digite no app: `192.168.0.15:8000` e toque em **Testar e salvar**.
6. Entre com **marina@gymtune.app / senha12345** (tem um botão "Usar conta de teste") ou crie a sua conta.
7. Vá em **Rádios → Conectar** e a música começa a tocar. 🎶

### Se o app não achar o servidor
- O Windows costuma perguntar sobre o **Firewall** na primeira vez que o servidor liga. Clique em **Permitir acesso** (rede privada).
- Confira se o celular está no **mesmo Wi-Fi** do PC (não vale dados móveis nem Wi-Fi de visitantes).
- Teste no navegador do celular: abra `http://IP-DO-PC:8000/api/saude`. Se aparecer `{"ok":true}`, o servidor está acessível.
- Se mudou de Wi-Fi, o IP do PC pode ter mudado: rode `ipconfig` de novo.

### Outros jeitos de testar
- **Emulador do Android Studio:** `npx expo start --android`. O endereço do servidor já vem certo (`10.0.2.2:8000`).
- **Simulador de iPhone (só Mac):** `npx expo start --ios` e use `localhost:8000`.
- **No navegador do PC:** `npx expo start --web` (útil pra ver as telas, mas o ideal é o celular).

## Como as coisas funcionam no app
| Recurso | Como é no app |
|---|---|
| Música | Toca o mesmo stream das rádios do site (passa pelo servidor, que só libera se você estiver conectado). A barrinha de música fica embaixo de todas as telas, com ▶/⏸ e volume. |
| Conectar no rádio | **Simulado** (modo teste): o servidor entrega o código do rádio, igual no site. Pra usar Bluetooth de verdade seria preciso gerar um app próprio (não dá no Expo Go) — a troca é só na função `conectar` em `src/app/(tabs)/radios.tsx`. |
| Check-in por QR Code | Usa a câmera do celular (o app pede permissão). Dá pra digitar o código também. Código de teste: `GYMTUNE-RITMO-CENTRO`. |
| Treino e pontos | +10 pts a cada 15 min completos de música (só entram quando você toca em **Finalizar treino**) e +20 pts pelo check-in do dia. |
| Grupos | De 3 a 5 pessoas. Compartilhe o **código** do grupo pelo botão de compartilhar (WhatsApp etc.). |

> Rádios configurados com playlist do Jamendo (`jamendo:tags`) ainda não tocam no app — só os que têm link de rádio (como os da SomaFM). Os rádios que vêm de fábrica funcionam.

## Mexendo no código
```
mobile/
  app.json            nome do app, permissões (câmera) e configurações do Expo
  src/app/            as TELAS (cada arquivo é uma tela; as pastas (tabs) são as abas de baixo)
    login.tsx, cadastro.tsx, servidor.tsx, historico.tsx, ajuda.tsx
    (tabs)/           inicio, radios, ranking, grupos, perfil
    grupo/            novo.tsx (criar grupo) e [id].tsx (desafio do grupo)
  src/components/     botões, cartões, barrinha de música, leitor de QR Code
  src/lib/            api.ts (fala com o servidor), player.tsx (música + batimento), tema, tipos
```
Verificar erros de código: `npm run check`.
