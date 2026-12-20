export interface TarefaAtendimento {
  conversaId: string;
  mensagemId: string;
}

export type Processador = (tarefa: TarefaAtendimento) => Promise<void>;

/**
 * Fila de mensagens a responder. O webhook só grava e enfileira
 * (responde em milissegundos); a IA roda fora da requisição.
 */
export interface FilaAtendimento {
  readonly tipo: 'memoria' | 'redis';
  enfileirar(tarefa: TarefaAtendimento): Promise<void>;
  aoProcessar(processador: Processador): void;
  /** Resolve quando não houver tarefa pendente (usado nos testes). */
  ocioso(): Promise<void>;
  fechar(): Promise<void>;
}

export const FILA = Symbol('FILA');
