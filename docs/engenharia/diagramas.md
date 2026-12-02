# Diagramas de engenharia — GymTune

Todos os diagramas usam **Mermaid**, que o GitHub desenha automaticamente ao abrir este arquivo.
O modelo de dados vem do schema real do PostgreSQL ([`backend/database/schema_postgres.sql`](../../backend/database/schema_postgres.sql)).

## 1. Casos de uso

```mermaid
flowchart LR
    Aluno["👤 Aluno"]
    AdmGrupo["👤 Administrador<br/>do grupo"]
    AdmAcad["👤 Administrador<br/>da academia"]
    AdmPlat["👤 Administrador<br/>da plataforma"]

    subgraph GymTune["Sistema GymTune"]
      direction TB
      subgraph Treino["Treino e pontos"]
        direction TB
        UC1([Cadastrar e entrar])
        UC2([Conectar ao rádio])
        UC3([Ouvir música])
        UC4([Finalizar treino])
        UC5([Check-in por QR Code])
      end
      subgraph Comunidade["Comunidade"]
        direction TB
        UC6([Ver ranking])
        UC7([Entrar em grupo])
        UC8([Ver histórico e perfil])
      end
      subgraph Grupos["Gestão de grupos"]
        direction TB
        UC9([Criar grupo])
        UC10([Criar desafio e convidar])
      end
      subgraph Futuro["Próxima versão"]
        UC11([Cadastrar pontos de rádio])
        UC12([Ver relatórios de engajamento])
      end
    end

    AdmGrupo -->|é um| Aluno
    Aluno --- Treino
    Aluno --- Comunidade
    AdmGrupo --- Grupos
    UC11 -.- AdmAcad
    UC12 -.- AdmPlat

    classDef futuro stroke-dasharray: 5 5
    class UC11,UC12 futuro
```

| Ator | Casos de uso |
|---|---|
| Aluno | Cadastrar e entrar; conectar ao rádio; ouvir música; finalizar treino; check-in por QR Code; ranking; entrar em grupo; histórico e perfil |
| Administrador do grupo | Criar grupo; criar desafio e convidar |
| Administrador da academia | Cadastrar pontos de rádio (próxima versão) |
| Administrador da plataforma | Ver relatórios de engajamento (próxima versão) |

Para o diagrama não virar um emaranhado de linhas, os casos de uso estão agrupados por assunto: quando um ator se liga a um grupo, ele participa de todos os casos de uso daquele grupo.
A seta "é um" representa uma **generalização**: o administrador do grupo também é um aluno e pode fazer tudo o que o aluno faz.
Os casos de uso com borda e ligação tracejadas são da próxima versão ([escopo da versão 1.0](requisitos.md#escopo-da-versão-10)); na 1.0, os pontos de rádio são configurados por carga inicial e script.

## 2. Modelo entidade-relacionamento (banco PostgreSQL)

```mermaid
erDiagram
    ACADEMIA ||--o{ USUARIO : "tem alunos"
    ACADEMIA ||--o{ PONTO_RADIO : "possui"
    ACADEMIA ||--o{ CHECKIN : "recebe"
    USUARIO ||--o{ CHECKIN : "faz"
    USUARIO ||--o{ SESSAO : "treina em"
    PONTO_RADIO ||--o{ SESSAO : "transmite em"
    USUARIO ||--o{ PONTUACAO : "acumula"
    USUARIO ||--o{ GRUPO : "cria"
    USUARIO ||--o{ MEMBRO_GRUPO : "participa"
    GRUPO ||--o{ MEMBRO_GRUPO : "tem"
    GRUPO ||--o{ DESAFIO : "promove"
    GRUPO ||--o{ CONVITE : "envia"

    ACADEMIA {
        int id PK
        text nome
        text unidade
        text endereco
        text cnpj
        text qr_token
    }
    USUARIO {
        int id PK
        text nome
        text email UK
        text senha_hash
        text cpf
        int academia_id FK
        int lgpd_aceite
        text criado_em
    }
    PONTO_RADIO {
        int id PK
        int academia_id FK
        text nome
        text tipo_conexao "bluetooth ou wifi"
        text identificador
        text estilo
        text stream_url
        text status
    }
    SESSAO {
        int id PK
        int usuario_id FK
        int ponto_id FK
        text inicio
        text fim
        text ultimo_sinal
        float minutos
        text status "em_andamento, finalizada, descartada"
        int pontos
    }
    CHECKIN {
        int id PK
        int usuario_id FK
        int academia_id FK
        text dia "unico por usuario, academia e dia"
        text metodo
        text status "valido ou revisao"
        int pontos
    }
    PONTUACAO {
        int id PK
        int usuario_id FK
        text origem "musica, checkin, bonus"
        int qtd
        text referencia
        float minutos
    }
    GRUPO {
        int id PK
        text nome
        int criador_id FK
        text codigo UK
        text status
    }
    MEMBRO_GRUPO {
        int grupo_id PK
        int usuario_id PK
        text papel "admin ou membro"
        text entrada
    }
    DESAFIO {
        int id PK
        int grupo_id FK
        text titulo
        text criterio "checkins, pontos, minutos"
        text inicio
        int dias
        text status
    }
    CONVITE {
        int id PK
        int grupo_id FK
        text destino
        text status
    }
```

O diagrama mostra só as colunas principais; colunas de exibição (como `cor`, `faixa`, `artista`, `ouvindo` e `sinal`) e as datas `criado_em` estão no schema.

**São 10 tabelas.** A especificação modela 12 entidades; três delas não viraram tabela: *Música/Playlist* (a música vem de um link de rádio na internet), *ProgressoDesafio* e *Ranking* (calculados na hora a partir de `pontuacao` e `checkin`).

## 3. Arquitetura

```mermaid
flowchart TB
    subgraph Clientes
      W[Site<br/>HTML, CSS e TypeScript]
      M[App mobile<br/>React Native e Expo]
    end
    subgraph Servidor
      API[API FastAPI<br/>main.py]
      R[Regras de negócio<br/>rules.py]
      S[Segurança<br/>token e hash scrypt]
    end
    DB[(PostgreSQL)]
    EXT[Rádios da internet<br/>SomaFM e Jamendo]

    W -->|JSON sobre HTTP| API
    M -->|JSON sobre HTTP| API
    API --> R
    API --> S
    API --> DB
    API -->|repassa o áudio só a quem está conectado| EXT
    W -.->|toca o áudio via servidor| API
```

## 4. Sequência: do treino aos pontos

```mermaid
sequenceDiagram
    actor Aluno
    participant App as Site ou app
    participant API as API GymTune
    participant DB as PostgreSQL

    Aluno->>App: Escolhe um rádio na tela Rádios
    App->>API: POST /radios/{id}/conectar (identificador)
    API->>DB: Confere o identificador do ponto de rádio
    API->>DB: Cria a sessão (em andamento)
    API->>DB: Registra check-in do dia, se ainda não houver
    API-->>App: Sessão iniciada
    loop A cada intervalo
      App->>API: POST /sessao/heartbeat
      API->>DB: Atualiza o último sinal
    end
    App->>API: GET /radios/{id}/audio
    API-->>App: Áudio (403 se não estiver conectado)
    Aluno->>App: Toca em Finalizar treino
    App->>API: POST /sessao/finalizar
    API->>DB: Soma os blocos de 15 min e grava em pontuacao
    API-->>App: Minutos, blocos e pontos creditados
```
