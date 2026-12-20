import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ENV, type Env } from '../config/env';
import { FILA, type FilaAtendimento } from './fila';
import { FilaBullMq } from './fila-bullmq';
import { FilaEmMemoria } from './fila-em-memoria';

/** Com REDIS_URL usa BullMQ; sem ela, a fila em memória. */
@Global()
@Module({
  providers: [
    {
      provide: FILA,
      inject: [ENV],
      useFactory: (env: Env): FilaAtendimento =>
        env.REDIS_URL ? new FilaBullMq(env.REDIS_URL) : new FilaEmMemoria(),
    },
  ],
  exports: [FILA],
})
export class FilaModule implements OnApplicationShutdown {
  constructor(@Inject(FILA) private readonly fila: FilaAtendimento) {}

  onApplicationShutdown(): Promise<void> {
    return this.fila.fechar();
  }
}
