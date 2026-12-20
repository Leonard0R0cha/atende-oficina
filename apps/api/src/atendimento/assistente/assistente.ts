import type { Conversa, Mensagem, Oficina } from '../../database/schema';
import type { Ferramenta } from './ferramentas';

export interface ContextoAtendimento {
  oficina: Oficina;
  conversa: Conversa;
  historico: Mensagem[];
  ferramentas: Ferramenta[];
  agora: Date;
}

export interface RespostaAssistente {
  texto: string;
  ferramentasUsadas: string[];
  /** true quando o modelo se recusou a responder; o atendimento passa para humano. */
  recusou?: boolean;
}

export interface Assistente {
  readonly nome: 'claude' | 'simulado';
  responder(ctx: ContextoAtendimento): Promise<RespostaAssistente>;
}

export const ASSISTENTE = Symbol('ASSISTENTE');
