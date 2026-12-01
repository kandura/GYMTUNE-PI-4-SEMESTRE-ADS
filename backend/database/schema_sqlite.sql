CREATE TABLE academia (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, unidade TEXT, endereco TEXT, cnpj TEXT, qr_token TEXT NOT NULL
);

CREATE TABLE usuario (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT UNIQUE NOT NULL, senha_hash TEXT NOT NULL,
  cpf TEXT, endereco TEXT, academia_id INTEGER REFERENCES academia(id), cor TEXT NOT NULL DEFAULT '#FF5A36',
  lgpd_aceite INTEGER NOT NULL DEFAULT 0, criado_em TEXT NOT NULL
);

CREATE TABLE ponto_radio (
  id INTEGER PRIMARY KEY, academia_id INTEGER NOT NULL REFERENCES academia(id), nome TEXT NOT NULL,
  tipo_conexao TEXT NOT NULL CHECK (tipo_conexao IN ('bluetooth','wifi')), identificador TEXT NOT NULL,
  estilo TEXT NOT NULL, faixa TEXT, artista TEXT, stream_url TEXT, ouvindo INTEGER NOT NULL DEFAULT 0, sinal INTEGER NOT NULL DEFAULT 3,
  cor TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'online'
);

CREATE TABLE sessao (
  id INTEGER PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuario(id), ponto_id INTEGER NOT NULL REFERENCES ponto_radio(id),
  inicio TEXT NOT NULL, fim TEXT, ultimo_sinal TEXT NOT NULL, minutos REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('em_andamento','finalizada','descartada')), pontos INTEGER NOT NULL DEFAULT 0,
  conectado INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE checkin (
  id INTEGER PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuario(id), academia_id INTEGER NOT NULL REFERENCES academia(id),
  dia TEXT NOT NULL, criado_em TEXT NOT NULL, metodo TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'valido', pontos INTEGER NOT NULL,
  UNIQUE (usuario_id, academia_id, dia)
);

CREATE TABLE grupo (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, descricao TEXT, cor TEXT NOT NULL, criador_id INTEGER NOT NULL REFERENCES usuario(id),
  codigo TEXT UNIQUE NOT NULL, criado_em TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ativo'
);

CREATE TABLE membro_grupo (
  grupo_id INTEGER NOT NULL REFERENCES grupo(id), usuario_id INTEGER NOT NULL REFERENCES usuario(id),
  papel TEXT NOT NULL CHECK (papel IN ('admin','membro')), entrada TEXT NOT NULL, PRIMARY KEY (grupo_id, usuario_id)
);

CREATE TABLE convite (
  id INTEGER PRIMARY KEY, grupo_id INTEGER NOT NULL REFERENCES grupo(id), destino TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pendente'
);

CREATE TABLE desafio (
  id INTEGER PRIMARY KEY, grupo_id INTEGER NOT NULL REFERENCES grupo(id), titulo TEXT NOT NULL,
  criterio TEXT NOT NULL CHECK (criterio IN ('checkins','pontos','minutos')), inicio TEXT NOT NULL, dias INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'ativo'
);

CREATE TABLE pontuacao (
  id INTEGER PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuario(id), origem TEXT NOT NULL CHECK (origem IN ('musica','checkin','bonus')),
  qtd INTEGER NOT NULL, criado_em TEXT NOT NULL, referencia TEXT, minutos REAL NOT NULL DEFAULT 0
);

CREATE INDEX ix_pont_user ON pontuacao(usuario_id, criado_em);
