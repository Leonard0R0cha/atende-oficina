import type { Oficina } from '../database/schema';
import type { Ferramenta } from '../ia/ferramenta';

/** Conversa do assistente interno: o mecânico (ou atendente) pergunta, o assistente responde. */
export interface MensagemCopiloto {
  papel: 'equipe' | 'assistente';
  texto: string;
}

export interface ContextoCopiloto {
  oficina: Oficina;
  mensagens: MensagemCopiloto[];
  ferramentas: Ferramenta[];
  agora: Date;
}

export interface RespostaCopiloto {
  texto: string;
  ferramentasUsadas: string[];
  recusou?: boolean;
}

export interface Copiloto {
  readonly nome: 'claude' | 'simulado';
  responder(ctx: ContextoCopiloto): Promise<RespostaCopiloto>;
}

export const COPILOTO = Symbol('COPILOTO');
