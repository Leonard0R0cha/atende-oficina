import Anthropic from '@anthropic-ai/sdk';
import { Global, Module } from '@nestjs/common';
import { ENV, type Env } from '../config/env';

/** Cliente da API da Anthropic, ou null quando a demo roda no modo simulado. */
export const CLIENTE_IA = Symbol('CLIENTE_IA');

/** Uma resposta de chat não pode prender o worker por minutos. */
const TIMEOUT_IA_MS = 60_000;

@Global()
@Module({
  providers: [
    {
      provide: CLIENTE_IA,
      inject: [ENV],
      useFactory: (env: Env): Anthropic | null =>
        env.ASSISTENTE === 'claude' ? new Anthropic({ timeout: TIMEOUT_IA_MS, maxRetries: 2 }) : null,
    },
  ],
  exports: [CLIENTE_IA],
})
export class IaModule {}
