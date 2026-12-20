import { Global, Module } from '@nestjs/common';
import { carregarEnv, ENV } from './env';

/** Valida as variáveis de ambiente uma vez e as entrega por injeção (token ENV). */
@Global()
@Module({
  providers: [{ provide: ENV, useFactory: () => carregarEnv() }],
  exports: [ENV],
})
export class ConfigModule {}
