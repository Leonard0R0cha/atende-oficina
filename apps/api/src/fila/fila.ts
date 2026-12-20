import { Logger } from '@nestjs/common';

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

/**
 * Fila em memória: processa em ordem dentro de cada conversa e em paralelo
 * entre conversas. Serve para desenvolvimento, testes e demo de uma instância.
 */
export class FilaEmMemoria implements FilaAtendimento {
  readonly tipo = 'memoria' as const;
  private readonly logger = new Logger('FilaEmMemoria');
  private processador?: Processador;
  private readonly cadeias = new Map<string, Promise<void>>();

  aoProcessar(processador: Processador): void {
    this.processador = processador;
  }

  enfileirar(tarefa: TarefaAtendimento): Promise<void> {
    const anterior = this.cadeias.get(tarefa.conversaId) ?? Promise.resolve();
    const proxima = anterior
      .then(() => this.processador?.(tarefa))
      .catch((erro: unknown) =>
        this.logger.error({ err: erro, tarefa }, 'Falha ao processar tarefa'),
      )
      .finally(() => {
        if (this.cadeias.get(tarefa.conversaId) === proxima) {
          this.cadeias.delete(tarefa.conversaId);
        }
      });
    this.cadeias.set(tarefa.conversaId, proxima);
    return Promise.resolve();
  }

  async ocioso(): Promise<void> {
    while (this.cadeias.size > 0) {
      await Promise.all(this.cadeias.values());
    }
  }

  async fechar(): Promise<void> {
    await this.ocioso();
  }
}
