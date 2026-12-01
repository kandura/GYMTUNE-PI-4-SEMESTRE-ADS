# Mapeamento de riscos — GymTune

Método da Aula 6: **Risco = Probabilidade × Impacto**, com escala de 1 a 5 em cada eixo (análise qualitativa e pontuação numérica).

| Pontuação | Nível | Estratégia padrão |
|---|---|---|
| 1 a 5 | Baixo | Aceitar e monitorar |
| 6 a 12 | Médio | Mitigar ou transferir |
| 15 a 25 | Alto | Evitar ou mitigar com prioridade |

## 1. Estrutura analítica dos riscos (EAR)

| Categoria | Riscos |
|---|---|
| **Técnico** | R01 detecção no iOS · R02 fraude nos pontos · R03 rádios externos fora do ar · R07 segredo padrão em produção |
| **Legal e externo** | R04 licença de música (ECAD) · R05 LGPD |
| **Produto e escopo** | R06 funções previstas e não entregues · R08 detecção Bluetooth/Wi-Fi simulada |
| **Gestão do projeto** | R09 cronograma e andamento desatualizados · R10 linha de base não salva |
| **Equipe** | R11 baixo domínio do código pela equipe · R12 prazo da entrega final |
| **Dados e infraestrutura** | R13 datas gravadas como texto no banco · R14 perda de dados e ambiente de demonstração |

## 2. Registro de riscos

| ID | Risco | Prob. | Imp. | Pontos | Nível | Resposta (estratégia) | Ação | Contingência |
|---|---|:-:|:-:|:-:|---|---|---|---|
| R01 | O Safari no iOS não tem Web Bluetooth, e a detecção automática falha para parte dos alunos | 5 | 3 | 15 | Alto | Mitigar | QR Code e identificador de rede como alternativa (já existe) | Check-in manual por QR na recepção |
| R02 | Fraude: aluno ganha pontos sem estar na academia | 3 | 5 | 15 | Alto | Mitigar | Rotas de áudio só para conectados; check-in único por dia; revisão de check-ins em unidades diferentes (RN25) | Bloquear pontos em revisão manual |
| R03 | Rádios da internet (SomaFM, Jamendo) saem do ar ou mudam o endereço | 3 | 3 | 9 | Médio | Mitigar | Endereços alternativos por rádio e música de reserva | Trocar o link com `definir_musica.py` |
| R04 | Tocar música em local público exige licença (ECAD) e respeito aos termos dos serviços | 4 | 5 | 20 | Alto | Evitar | Uso restrito ao projeto acadêmico; contratar música licenciada antes de ir a uma academia real | Suspender o rádio e usar playlist licenciada |
| R05 | Dados pessoais (CPF, endereço, hábitos de treino e localização) sem política de privacidade completa | 3 | 5 | 15 | Alto | Mitigar | Aceite da LGPD no cadastro (já existe); redigir política; coletar só o necessário | Anonimizar ou apagar dados sob pedido |
| R06 | Funções previstas e não entregues: notificações, painel da academia, relatórios (RF18 a RF20) | 5 | 3 | 15 | Alto | Aceitar e comunicar | Declarar como "próximos passos" na apresentação | Priorizar no próximo ciclo |
| R07 | Segredo do token padrão (`dev-only-change-me`) e modo demonstração ligados em produção | 3 | 5 | 15 | Alto | Evitar | Definir `GYMTUNE_SECRET` e `GYMTUNE_DEMO=0` no deploy; checklist de implantação | Trocar o segredo e invalidar os tokens |
| R08 | A detecção Bluetooth/Wi-Fi é simulada na demonstração | 5 | 3 | 15 | Alto | Aceitar e comunicar | Explicar na apresentação; trocar só a função em [`radio-detect.ts`](../../frontend/src/radio-detect.ts) para um aparelho real | Mostrar o QR Code |
| R09 | O cronograma e o custo não refletem o andamento real (fases de desenvolvimento sem custo real) | 4 | 3 | 12 | Médio | Mitigar | Atualizar o % concluído no MS Project | Explicar a diferença na apresentação |
| R10 | Linha de base não salva, o que impede o valor agregado (CPI e SPI) | 5 | 2 | 10 | Médio | Evitar | Definir a linha de base e recalcular | Estimar o valor agregado manualmente |
| R11 | Baixo domínio do código pela equipe, pois o sistema foi construído com apoio de IA generativa | 4 | 5 | 20 | Alto | Mitigar | Dividir blocos de estudo; ensaiar perguntas; cada pessoa executa o sistema e lê seu bloco; declarar o uso de IA | Responder com transparência e apontar a documentação |
| R12 | Prazo curto até a apresentação para concluir as entregas | 4 | 4 | 16 | Alto | Mitigar | Priorizar requisitos, matriz e README; dividir entregas por pessoa | Reduzir o escopo da apresentação ao essencial |
| R13 | Datas e horas guardadas como texto no banco (limita consultas por período) | 3 | 2 | 6 | Médio | Aceitar | Registrar como melhoria futura (`timestamp`) | Converter em consulta |
| R14 | Falha no ambiente na hora da demonstração (banco, rede, rádio externo) | 3 | 4 | 12 | Médio | Mitigar | Subir tudo com Docker; testar antes; vídeo de reserva | Apresentar com o vídeo gravado |

## 3. Matriz de probabilidade × impacto

| Prob. \ Imp. | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| **5** | | R10 | R01, R06, R08 | | |
| **4** | | | R09 | R12 | R04, R11 |
| **3** | | R13 | R03 | R14 | R02, R05, R07 |
| **2** | | | | | |
| **1** | | | | | |

Distribuição: **9 riscos altos**, 5 médios e nenhum baixo.

## 4. Ordem de prioridade

1. **R04 e R11 (20 pontos)**: a licença de música e o domínio do código pela equipe.
2. **R12 (16)**: prazo.
3. **R02, R05 e R07 (15)**: segurança e privacidade, a tratar antes de qualquer uso real.
4. **R01, R06 e R08 (15)**: limitações de escopo, que devem ser comunicadas com clareza na apresentação.
