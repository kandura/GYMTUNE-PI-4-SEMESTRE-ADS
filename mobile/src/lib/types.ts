// Formatos das respostas do servidor (iguais aos do site).
export type Periodo = "semana" | "mes" | "ano";
export type Criterio = "checkins" | "pontos" | "minutos";

export interface Usuario {
  id: number; nome: string; primeiro_nome: string; email: string; iniciais: string; cor: string;
  academia: string | null; unidade: string | null; desde: string;
}
export interface Radio {
  id: number; nome: string; tipo: "bluetooth" | "wifi"; estilo: string; faixa: string | null; artista: string | null;
  ouvindo: number; sinal: number; cor: string; status: "online" | "offline"; audio: string | null; playlist: boolean;
}
export interface Sessao {
  id: number; segundos: number; bloco_segundos: number; no_bloco: number; falta: number; blocos: number; pendentes: number;
  conectado: boolean; radio: Radio; tipo_conexao: "bluetooth" | "wifi"; pontos_por_bloco: number;
}
export interface CheckinHoje { feito: boolean; hora: string | null; metodo: string | null; pontos: number; sequencia: number }
export interface LinhaRanking {
  posicao: number; pontos: number; checkins: number; minutos?: number;
  usuario_id?: number; nome?: string; iniciais?: string; cor?: string; voce?: boolean;
  grupo_id?: number; membros?: { iniciais: string; cor: string }[]; qtd_membros?: number; variacao?: number; meu_grupo?: boolean;
}
export interface RankingResp { periodo: Periodo; atualizado: string; rotulo?: string; total_grupos?: number; linhas: LinhaRanking[] }
export interface Participante { usuario_id: number; nome: string; iniciais: string; cor: string; pontos: number; checkins: number; minutos: number; posicao: number }
export interface Desafio {
  id: number; titulo: string; criterio: Criterio; criterio_label: string; dias: number; dia: number; restantes: number; inicio: string;
  status: string; ranking: Participante[]; minha_posicao: Participante | null;
}
export interface Grupo {
  id: number; nome: string; descricao: string | null; cor: string; codigo: string; papel: "admin" | "membro" | null; qtd_membros: number;
  membros: { id: number; iniciais: string; cor: string; nome: string }[]; desafio: Desafio | null;
  calendario?: { n: number; status: "checkin" | "faltou" | "hoje" | "seguir"; hoje: boolean }[];
  convites?: { destino: string; status: string }[];
}
export interface Perfil {
  usuario: Usuario; pontos_totais: number; treinos_mes: number; checkins_mes: number; sequencia: number; minutos_musica: number;
  atividade: { origem: string; qtd: number; minutos: number; quando: string }[];
  grupos: { id: number; nome: string; cor: string; posicao: number | null }[];
}
export interface Historico {
  pontos: { origem: string; qtd: number; quando: string; minutos: number }[];
  sessoes: { inicio: string; minutos: number; status: string; pontos: number }[];
}
