import { Logger } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import type { FilaAtendimento, Processador, TarefaAtendimento } from './fila';

const NOME = 'atendimento';

/**
 * Fila no Redis com BullMQ: sobrevive a reinícios, tenta de novo com
 * backoff exponencial e permite rodar o worker em outra instância.
 */
export class FilaBullMq implements FilaAtendimento {
  readonly tipo = 'redis' as const;
  private readonly logger = new Logger('FilaBullMq');
  private readonly conexao: Redis;
  private readonly fila: Queue<TarefaAtendimento>;
  private worker?: Worker<TarefaAtendimento>;

  constructor(redisUrl: string, private readonly concorrencia = 5) {
    this.conexao = new Redis(redisUrl, { maxRetriesPerRequest: null });
    this.fila = new Queue<TarefaAtendimento>(NOME, { connection: this.conexao });
  }

  async enfileirar(tarefa: TarefaAtendimento): Promise<void> {
    await this.fila.add('responder', tarefa, {
      jobId: tarefa.mensagemId, // a mesma mensagem nunca entra duas vezes
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    });
  }

  aoProcessar(processador: Processador): void {
    this.worker = new Worker<TarefaAtendimento>(NOME, (job) => processador(job.data), {
      connection: this.conexao.duplicate(),
      concurrency: this.concorrencia,
    });
    this.worker.on('failed', (job, err) =>
      this.logger.error({ err, tarefa: job?.data, tentativa: job?.attemptsMade }, 'Tarefa falhou'),
    );
  }

  async ocioso(): Promise<void> {
    const pendentes = async () => {
      const c = await this.fila.getJobCounts('waiting', 'active', 'delayed');
      return (c.waiting ?? 0) + (c.active ?? 0) + (c.delayed ?? 0);
    };
    while ((await pendentes()) > 0) {
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  async fechar(): Promise<void> {
    await this.worker?.close();
    await this.fila.close();
    this.conexao.disconnect();
  }
}
