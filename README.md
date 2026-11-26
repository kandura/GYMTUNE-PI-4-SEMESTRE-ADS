# GymTune

## Sobre o projeto

GymTune é uma plataforma para academias que busca aumentar o engajamento dos alunos por meio de música, presença e desafios em grupo.

A proposta une a experiência do treino a elementos de gamificação: o aluno entra na unidade, confirma sua presença e utiliza pontos de rádio cadastrado para acessar a trilha sonora da academia. A atividade gera pontos para um ranking geral e para desafios compartilhados entre membros de um grupo.

O projeto está sendo desenvolvido como trabalho do quarto semestre de Análise e Desenvolvimento de Sistemas da FATEC Indaiatuba. Também integra disciplinas de programação web, bancos de dados, arquitetura de software e interação humano-computador.

## Estado atual do desenvolvimento

Nesta etapa, o projeto já possui:

- Cadastro de alunos com validação de nome, e-mail e senha.
- Senhas armazenadas com Argon2.
- Login com cookie de sessão assinado e revogável.
- Logout com revogação da sessão correspondente.
- Consulta dos dados do usuário autenticado.
- Vinculação automática de novos usuários a uma unidade de demonstração.
- Limite de tentativas de login por conta e por origem.
- Migrations versionadas para usuário, unidade e sessão.
- Frontend responsivo em React e TypeScript.
- Telas de cadastro, login e início da área autenticada.
- Comunicação preparada entre frontend e API por requisições HTTP.
- Testes automatizados do cadastro, autenticação e sessões.

O fluxo principal já disponível é:

```text
Cadastro -> Login -> Consulta da sessão -> Logout
```

O dashboard continua preparado para receber dados da API, mas ainda não mostra pontuação, ranking ou desafios reais. No momento, essa tela representa a estrutura da interface enquanto esses serviços são desenvolvidos.

## Tecnologias utilizadas

**Backend**

- Python
- FastAPI
- Pydantic
- SQLAlchemy
- Alembic
- PostgreSQL
- Argon2

**Frontend**

- TypeScript
- React
- React Router
- Vite
- CSS responsivo

**Testes e ambiente local**

- pytest
- HTTPX
- FastAPI TestClient
- PostgreSQL local ou cluster isolado para desenvolvimento

## Como executar localmente

### Backend

Na raiz do projeto:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e '.[test]'
```

Configure o arquivo `.env` com:

```dotenv
DATABASE_URL=postgresql+psycopg://usuario:sua_senha@127.0.0.1:5432/seu_banco
SESSION_SECRET_KEY=uma_chave_longa_e_aleatoria
SESSION_COOKIE_SECURE=false
```

Em desenvolvimento local via HTTP, `SESSION_COOKIE_SECURE=false`. Em HTTPS, utilize `true`.

Aplique as migrations e inicie a API:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Frontend

Em outro terminal:

```powershell
cd frontend
npm install
npm run dev
```

O frontend ficará disponível em `http://127.0.0.1:5173` e a API em `http://127.0.0.1:8000`.

## Próximos passos

- Conectar a home à API por meio do dashboard autenticado.
- Criar unidade e ponto de rádio.
- Implementar check-in por Bluetooth, rede local ou QR Code.
- Desenvolver sessões de treino e contabilização de pontos por blocos de quinze minutos.
- Implementar grupos, convites e membros.
- Criar desafios internos e acompanhar o progresso de cada participante.
- Construir rankings geral e por grupo.
- Adicionar histórico de check-ins, sessões e pontos.
- Integrar notificações e painel administrativo.
- Fazer uma validação técnica do fluxo de conexão ao ponto de rádio antes de considerar a detecção presencial definitiva.

## Escopo atual da demonstração

A integração completa com Bluetooth, Web Bluetooth, reprodução de música externa e detecção física não faz parte da implementação concluída. Esses recursos dependem de compatibilidade entre navegador e celular, além de uma validação técnica sobre como comprovar a presença na unidade.

Por isso, o próximo desenvolvimento prioriza os fluxos que dependem de banco e API, mantendo o ponto de rádio como uma representação preparada para integração futura.
