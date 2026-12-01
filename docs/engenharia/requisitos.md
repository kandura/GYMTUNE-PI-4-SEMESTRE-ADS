# Requisitos funcionais e não funcionais — GymTune

Fonte: *GymTune — Especificação do Produto e Telas*.
Este documento define o que o sistema deve fazer (requisitos funcionais) e com que qualidade (requisitos não funcionais). A coluna **Como está no sistema** liga cada requisito à parte do código que o atende.

## Atores

| Ator | Descrição |
|---|---|
| Aluno | Cria conta, conecta ao rádio da academia, ouve música, faz check-in, participa de grupos e acompanha o ranking |
| Administrador do grupo | Aluno que criou um grupo; convida amigos e cria desafios |
| Administrador da academia | Responsável pela unidade e pelos seus pontos de rádio |
| Administrador da plataforma | Gestão geral, suporte e moderação |

O diagrama de casos de uso está em [diagramas.md](diagramas.md#1-casos-de-uso).

## Escopo da versão 1.0

A versão 1.0 cobre a **jornada completa do aluno**: cadastro, conexão ao rádio, treino com música, pontos, check-in, grupos, desafios, ranking e histórico, no site e no app de celular. As funções de gestão da academia e da plataforma (notificações, painel da academia e relatórios de engajamento) ficam para a versão seguinte.

## Requisitos funcionais

| ID | Requisito | Definição | Como está no sistema |
|---|---|---|---|
| RF01 | Cadastro e login de alunos | O aluno cria a conta com nome, e-mail, CPF, endereço e senha, aceitando os termos de uso de dados. Depois entra com e-mail e senha. | `POST /api/auth/register` valida o CPF (dígitos verificadores), a senha mínima de 8 caracteres, o e-mail único e o aceite da LGPD. `POST /api/auth/login` devolve o token de acesso |
| RF02 | Pontos de Rádio da academia | Cada academia tem pontos de rádio cadastrados com nome, tipo de conexão (Bluetooth ou Wi-Fi), identificador técnico, estilo musical e origem da música. | Tabela `ponto_radio`. Os pontos são criados na carga inicial do banco (`db.py`), e a música de cada um é trocada pelo script `definir_musica.py` |
| RF03 | Detecção da conexão ao Ponto de Rádio | O sistema confirma que o aluno está perto do rádio, comparando o identificador enviado pelo aparelho (UUID do beacon Bluetooth ou SSID da rede) com o cadastro. | `POST /api/radios/{id}/conectar` compara o identificador e responde 403 se não bater. A leitura no aparelho fica isolada em `frontend/src/radio-detect.ts`. Para apresentar sem hardware, o modo demonstração (`GYMTUNE_DEMO=1`) fornece o identificador por `/api/demo/identificador` |
| RF04 | Player liberado só com conexão | A música só toca para quem está conectado àquele ponto de rádio. | O áudio passa pelo servidor em `/api/radios/{id}/audio`, que responde 403 a quem não tem conexão ativa com aquele rádio |
| RF05 | Sessão de Treino | Ao conectar ao rádio, começa uma sessão de treino que registra início, último sinal e minutos. | A sessão é criada em `/conectar` com o status `em_andamento` e consultada em `GET /api/sessao` |
| RF06 | Contagem em blocos de 15 minutos | O tempo de música conta em blocos completos de 15 minutos; frações de bloco não geram pontos. | `rules.blocks_for`; a tela mostra o progresso do bloco atual |
| RF07 | Finalização do treino | O aluno finaliza o treino manualmente. Se ficar sem sinal além do limite, a sessão é encerrada automaticamente. | Botão **Finalizar treino** (`POST /api/sessao/finalizar`). O site e o app enviam um sinal a cada 15 s (`/sessao/heartbeat`); depois de 5 min sem sinal a sessão é descartada |
| RF08 | Crédito de pontos ao finalizar | Os pontos da sessão ficam pendentes e só entram no saldo quando o treino é finalizado. | `finish_session` grava o crédito em `pontuacao` com a origem `musica` |
| RF09 | Check-in automático ou por QR Code | O check-in do dia é feito automaticamente ao conectar ao rádio ou pelo QR Code da recepção. | Automático em `/conectar` (método `bluetooth_auto` ou `wifi_auto`); manual em `POST /api/checkin/qr`, que confere o código da academia |
| RF10 | Um check-in válido por dia | Cada aluno tem no máximo um check-in válido por academia e por dia. | Restrição `UNIQUE (usuario_id, academia_id, dia)` no banco; um novo pedido no mesmo dia devolve o check-in já feito |
| RF11 | Grupos de 3 a 5 membros | O grupo aceita até 5 membros, e o desafio só fica ativo com pelo menos 3. | `rules.can_join_group` e `rules.can_start_challenge`; o desafio fica `planejado` até o grupo ter 3 membros |
| RF12 | Convite por código | O administrador do grupo convida amigos, e quem tem o código entra no grupo. | Cada grupo recebe um código único (ex.: `TREINO-4F2A`); entrada em `POST /api/grupos/entrar`; convites registrados em `convite` e listados no grupo |
| RF13 | Desafios do grupo | O administrador cria desafios com critério (check-ins, pontos ou minutos de música) e duração de 1 a 365 dias. | `POST /api/grupos/{id}/desafios`, só para o administrador; não permite dois desafios ativos com o mesmo critério |
| RF14 | Painel de progresso do desafio | O grupo vê o dia atual do desafio, o calendário dia a dia e a posição de cada membro. | `GET /api/grupos/{id}` devolve o calendário (check-in, faltou, hoje, a seguir) e o ranking do desafio |
| RF15 | Ranking por período | O ranking geral é exibido por semana, mês e ano, para alunos e para grupos. | `GET /api/ranking?periodo=semana\|mes\|ano&escopo=usuarios\|grupos`, com desempate por check-ins |
| RF16 | Mini-ranking do grupo | Cada grupo mostra a classificação dos seus membros. | Ranking do desafio em `GET /api/grupos/{id}` |
| RF17 | Histórico e perfil | O aluno consulta seus pontos, treinos, sequência de dias e grupos. | `GET /api/historico` e `GET /api/perfil`, nas telas Histórico e Perfil |

## Requisitos não funcionais

| ID | Categoria | Definição | Como está no sistema |
|---|---|---|---|
| RNF01 | Disponibilidade | O sistema sobe com um único comando e informa se está funcionando. | Docker Compose com scripts `iniciar`; rota `GET /api/saude` para monitoramento |
| RNF02 | Desempenho | A música é liberada na mesma ação em que o aluno conecta ao rádio, sem etapas intermediárias. | `/conectar` já devolve a sessão e o endereço do áudio; consultas externas têm tempo limite e cache de 20 s |
| RNF03 | Escalabilidade | O modelo atende várias academias, cada uma com vários pontos de rádio e alunos. | Rádios, alunos e check-ins ligados a `academia_id`; ranking calculado por academia |
| RNF04 | Segurança | Senhas nunca são guardadas em texto e todo acesso exige autenticação com validade. | Hash **scrypt** com sal aleatório; token assinado com HMAC-SHA256 e validade de 7 dias; segredo definido por `GYMTUNE_SECRET` |
| RNF05 | LGPD | A coleta de dados pessoais depende de consentimento explícito. | Cadastro bloqueado sem o aceite dos termos; o aceite fica gravado em `usuario.lgpd_aceite` |
| RNF06 | Compatibilidade | Aparelhos sem Bluetooth na web (iOS/Safari) têm uma alternativa para participar. | `capabilities()` verifica o suporte do aparelho; check-in por QR Code e conexão por identificador de rede |
| RNF07 | Usabilidade | O aluno libera a música em até 2 toques, e as mensagens de erro são claras e em português. | Na tela **Rádios**: escolher o rádio e conectar. As mensagens de validação são traduzidas para frases simples (`erro_de_validacao`) |
| RNF08 | Confiabilidade dos pontos | A contabilização dos pontos é única e não duplica créditos. | Livro de pontos (`pontuacao`) como fonte única; check-in único por dia garantido pelo banco |
| RNF09 | Manutenibilidade | O código é separado em camadas, e as regras de negócio ficam isoladas. | Frontend, API (`main.py`), regras puras (`rules.py`) e banco separados; trocar a detecção do rádio altera só `radio-detect.ts` |
| RNF10 | Auditoria | Todo crédito de pontos fica registrado com origem, momento e referência. | Cada linha de `pontuacao` guarda origem (`musica`, `checkin`, `bonus`), horário e referência (sessão ou dia) |
| RNF11 | Resiliência | Uma perda breve de conexão não encerra o treino. | Tolerância de 5 min sem sinal (`DISCONNECT_LIMIT_MIN` em `rules.py`); o áudio tenta endereços alternativos da rádio |
| RNF12 | Portabilidade | O sistema roda no navegador e no celular sobre a mesma API. | Site (HTML, CSS e TypeScript) e app (React Native com Expo) consomem a mesma API; o banco é PostgreSQL, com SQLite nos testes |
