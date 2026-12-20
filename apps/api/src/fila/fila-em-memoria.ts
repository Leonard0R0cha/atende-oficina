import { Logger } from '@nestjs/common';
import type { FilaAtendimento, Processador, TarefaAtendimento } from './fila';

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
      .catch((erro: unknown) => this.logger.error({ err: erro, tarefa }, 'Falha ao processar tarefa'))
      .finally(() => {
        if (this.cadeias.get(tarefa.conversaId) === proxima) this.cadeias.delete(tarefa.conversaId);
      });
    this.cadeias.set(tarefa.conversaId, proxima);
    return Promise.resolve();
  }

  async ocioso(): Promise<void> {
    while (this.cadeias.size > 0) {
      await Promise.all(this.cadeias.values());
    }
  }

  fechar(): Promise<void> {
    return this.ocioso();
  }
}
