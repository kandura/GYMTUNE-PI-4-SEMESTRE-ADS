# GymTune — Projeto Interdisciplinar (FATEC Indaiatuba · ADS)

Site para academias: a música só toca quando o aluno está conectado no **rádio da academia**.
Treinou, ganhou ponto. Dá pra criar grupo com amigos (3 a 5 pessoas) e fazer desafios, tipo "40 dias, quem for mais vezes na academia".

**Feito com:** Python (FastAPI) · **PostgreSQL** · TypeScript · HTML · CSS

---
## Rodar (o banco é o PostgreSQL)
Você precisa de: **Python 3.10+** (https://www.python.org, marque **"Add Python to PATH"**) e **PostgreSQL**. O jeito mais fácil de ter o PostgreSQL é o **Docker Desktop** (https://www.docker.com).

**Jeito fácil (com Docker):**
1. Abra o Docker Desktop e espere ele ligar.
2. **Windows:** dois cliques em `iniciar-com-docker.bat`. **Linux/Mac:** `./iniciar.sh`
   (ele liga o PostgreSQL, cria as tabelas com dados de teste, e abre o site)
3. Entre em http://localhost:8000 com **marina@gymtune.app / senha12345**.

**Sem Docker (PostgreSQL instalado no computador):**
1. No pgAdmin (ou no `psql`) crie o usuário e o banco:
   ```sql
   CREATE USER gymtune WITH PASSWORD 'gymtune';
   CREATE DATABASE gymtune OWNER gymtune;
   ```
2. **Windows:** dois cliques em `iniciar.bat` (esse não usa Docker). Se o seu usuário/senha forem outros, defina antes:
   - PowerShell: `$env:DATABASE_URL="postgresql://USUARIO:SENHA@localhost:5432/gymtune"`
   - Linux/Mac: `export DATABASE_URL=postgresql://USUARIO:SENHA@localhost:5432/gymtune`

As tabelas e os dados de teste são criados sozinhos na primeira vez. Se preferir criar pelo script SQL:
`psql -U gymtune -d gymtune -f backend/database/gymtune_postgres_completo.sql` (estrutura + dados) ou só a estrutura em `backend/database/schema_postgres.sql`.

O JavaScript já vem compilado em `frontend/js`, então **não precisa do Node** pra rodar.

> Passo a passo manual: `cd backend`, `python -m venv .venv`, ativar o `.venv`, `python -m pip install -r requirements.txt`, `python -m uvicorn app.main:app`.

## App de celular (Expo)
Tem também o aplicativo mobile, na pasta `mobile/` (React Native + Expo, com as mesmas telas do site). Veja o passo a passo em `mobile/README.md`.
Resumo: deixe o `iniciar.bat` rodando (ele já aceita conexões do celular), instale o Node.js, rode `npm install` e `npx expo start` dentro de `mobile/`, abra no **Expo Go** e coloque o IP do PC como endereço do servidor.

## De onde vem a música?
Cada rádio da academia tem um **link de stream** (`stream_url` no banco). O site toca esse link numa barrinha no rodapé.
Já vem configurado com rádios da internet **sem propaganda** (SomaFM):

| Rádio | Estilo | Estação |
|---|---|---|
| Studio Bike | Eletrônica | Beat Blender |
| Musculação | Rock & Metal | Metal Detector |
| Funcional | Pop & Dance | PopTron |
| Cardio | Hits dos anos 80 | Underground 80s |
| Alongamento & Yoga | Lo-fi / Chill | Groove Salad |

**Trocar a música de um rádio** (rode dentro da pasta `backend`):
```
python definir_musica.py --listar
python definir_musica.py 2 http://ice1.somafm.com/metal-128-mp3
python definir_musica.py 3 https://link-de-qualquer-radio-na-internet.mp3
```
Onde achar links de rádios: https://www.radio-browser.info (lista aberta de rádios com o link de stream).

**Playlist própria, sem intervalo (API do Jamendo):** o Jamendo tem música livre e uma API grátis.
1. Crie uma conta em https://developer.jamendo.com e crie um app pra pegar o **client_id**.
2. Defina a chave: `$env:JAMENDO_CLIENT_ID="sua_chave"` (ou `export` no Linux/Mac).
3. Aponte o rádio pra playlist: `python definir_musica.py 2 jamendo:rock,pop` (as tags são os estilos).
O site busca as músicas, embaralha e toca uma depois da outra.

⚠️ **Importante:** isso funciona muito bem pro projeto da faculdade. Numa academia de verdade, tocar música em local público exige licença (no Brasil, o ECAD cobra), e os termos do SomaFM e do Jamendo precisam ser respeitados. Vale falar isso na apresentação.

## Como o site "trava" a música
O navegador **não** abre a rádio da internet direto: ele pede a música pro nosso servidor (`/api/radios/ID/audio`), e o servidor busca na rádio e repassa. Assim só toca pra quem está conectado naquele rádio (quem não está recebe erro 403), e não dá problema de bloqueio do navegador.
O aluno só escuta se estiver conectado no rádio (Bluetooth, Wi-Fi da academia ou QR Code). Se sair e ficar 5 minutos sem conexão, o treino é cancelado.
Nesta versão a detecção do Bluetooth/Wi-Fi é **simulada** (rota `/api/demo/identificador/...`, ligada por padrão). Pra usar com aparelho de verdade, é só trocar a função em `frontend/src/radio-detect.ts`.

## Pontos
- +10 pts a cada 15 minutos completos de música (só entram quando clica em **Finalizar treino**)
- +20 pts pelo check-in do dia (1 por dia)
- Ranking por semana, mês e ano. Empate: ganha quem tem mais check-ins.

## Pastas
- `backend/app/rules.py` — as regras de pontos e grupos
- `backend/app/main.py` — o servidor (API)
- `backend/app/db.py` — tabelas e dados de teste
- `backend/database/` — arquivos .sql do banco
- `backend/definir_musica.py` — troca a música dos rádios
- `frontend/src/` — código TypeScript · `frontend/js/` — o mesmo, já compilado · `frontend/css/` — estilos
- Se mexer no TypeScript: `cd frontend && npm install && npx tsc -p .` (ou `npx tsc -p . --watch`)

## Documentação
- [Requisitos funcionais e não funcionais](docs/engenharia/requisitos.md)
- [Diagramas de engenharia](docs/engenharia/diagramas.md) (casos de uso, modelo do banco, arquitetura e sequência)
- [Personas](docs/engenharia/personas.md)
- [Matriz de responsabilidades](docs/gestao/matriz-responsabilidades.md)
- [Mapeamento de riscos](docs/gestao/riscos.md)

## Testes
`cd backend && python -m pytest -q` (roda rápido num SQLite temporário, não mexe no seu banco)
(Rodando de verdade no PostgreSQL: `TEST_DATABASE_URL=postgresql://gymtune:gymtune@localhost:5432/gymtune_test python -m pytest -q` — esse banco é apagado a cada teste!)

## Problemas comuns
- **`uvicorn` não encontrado / `No module named uvicorn`:** use `python -m pip install -r requirements.txt` e `python -m uvicorn app.main:app` (sempre com `python -m`).
- **A música não toca:** conecte em um rádio na tela **Rádios**; se aparecer ▶ na barrinha, clique nele. Precisa de internet (as rádios vêm da internet).
- **Deu erro de conexão com o banco:** o PostgreSQL está ligado? O banco `gymtune` existe? Usuário e senha batem? (veja a mensagem no terminal)
- **Quero os dados de teste de novo:** apague o banco (`DROP DATABASE gymtune;`), crie de novo e rode o site.
- **Em produção:** defina `GYMTUNE_SECRET` com uma senha sua e `GYMTUNE_DEMO=0`.
