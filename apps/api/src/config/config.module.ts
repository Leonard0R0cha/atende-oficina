import { Global, Module } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../comum/relogio';
import { carregarEnv, ENV } from './env';

/** Valida as variáveis de ambiente uma vez e as entrega por injeção (token ENV), junto com o relógio. */
@Global()
@Module({
  providers: [
    { provide: ENV, useFactory: () => carregarEnv() },
    { provide: RELOGIO, useValue: (() => new Date()) satisfies Relogio },
  ],
  exports: [ENV, RELOGIO],
})
export class ConfigModule {}
