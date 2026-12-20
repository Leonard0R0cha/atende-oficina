import Anthropic from '@anthropic-ai/sdk';
import { Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { ASSISTENTE } from './assistente/assistente';
import { AtendimentoService, RELOGIO } from './assistente/atendimento.service';
import { ClaudeAssistente } from './assistente/claude.assistente';
import { SimuladoAssistente } from './assistente/simulado.assistente';
import { carregarEnv, ENV, type Env } from './config/env';
import { ConversasService } from './conversas/conversas.service';
import { EventosService } from './conversas/eventos.service';
import { abrirBanco, CONEXAO_DB, DB, type ConexaoDb } from './db/database';
import { semearDemo } from './db/seed';
import { FILA, FilaEmMemoria, type FilaAtendimento } from './fila/fila';
import { FilaBullMq } from './fila/fila-bullmq';
import { PainelController } from './http/painel.controller';
import { SaudeController } from './http/saude.controller';
import { WhatsappController } from './http/whatsapp.controller';
import { OficinaService } from './oficina/oficina.service';

const env = carregarEnv();

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: env.NODE_ENV === 'test' ? 'silent' : 'info',
        // SSE fica aberto por minutos; não faz sentido logar como requisição comum.
        autoLogging: { ignore: (req) => req.url?.endsWith('/eventos') ?? false },
        transport:
          env.NODE_ENV === 'development'
            ? { target: 'pino-pretty', options: { singleLine: true } }
            : undefined,
        redact: ['req.headers.authorization', 'req.headers.cookie'],
      },
    }),
  ],
  controllers: [WhatsappController, PainelController, SaudeController],
  providers: [
    { provide: ENV, useValue: env },
    {
      provide: CONEXAO_DB,
      inject: [ENV],
      useFactory: async (e: Env): Promise<ConexaoDb> => {
        const conexao = await abrirBanco({ databaseUrl: e.DATABASE_URL, pgliteDir: e.PGLITE_DIR });
        if (e.SEED_DEMO) await semearDemo(conexao.db);
        return conexao;
      },
    },
    { provide: DB, inject: [CONEXAO_DB], useFactory: (c: ConexaoDb) => c.db },
    {
      provide: FILA,
      inject: [ENV],
      useFactory: (e: Env): FilaAtendimento => {
        if (!e.REDIS_URL) return new FilaEmMemoria();
        return new FilaBullMq(e.REDIS_URL);
      },
    },
    {
      provide: ASSISTENTE,
      inject: [ENV, OficinaService],
      useFactory: (e: Env, oficinas: OficinaService) =>
        e.ASSISTENTE === 'claude'
          ? new ClaudeAssistente(new Anthropic(), e.CLAUDE_MODEL)
          : new SimuladoAssistente(oficinas),
    },
    { provide: RELOGIO, useValue: () => new Date() },
    OficinaService,
    ConversasService,
    EventosService,
    AtendimentoService,
  ],
})
export class AppModule implements OnApplicationShutdown {
  constructor(
    @Inject(FILA) private readonly fila: FilaAtendimento,
    @Inject(CONEXAO_DB) private readonly conexao: ConexaoDb,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await this.fila.fechar();
    await this.conexao.fechar();
  }
}
