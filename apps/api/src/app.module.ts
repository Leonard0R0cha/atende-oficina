import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { AgendaModule } from './agenda/agenda.module';
import { AtendimentoModule } from './atendimento/atendimento.module';
import { ConfigModule } from './config/config.module';
import { ENV, type Env } from './config/env';
import { ConversasModule } from './conversas/conversas.module';
import { DatabaseModule } from './database/database.module';
import { FilaModule } from './fila/fila.module';
import { OficinasModule } from './oficinas/oficinas.module';
import { OrdensModule } from './ordens/ordens.module';
import { SaudeModule } from './saude/saude.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';

@Module({
  imports: [
    // Infraestrutura (globais)
    ConfigModule,
    DatabaseModule,
    FilaModule,
    LoggerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        pinoHttp: {
          level: env.NODE_ENV === 'test' ? 'silent' : 'info',
          // SSE fica aberto por minutos; não faz sentido logar como requisição comum.
          autoLogging: { ignore: (req) => req.url?.endsWith('/eventos') ?? false },
          transport: env.NODE_ENV === 'development' ? { target: 'pino-pretty', options: { singleLine: true } } : undefined,
          redact: ['req.headers.authorization', 'req.headers.cookie'],
        },
      }),
    }),
    // Domínio
    OficinasModule,
    OrdensModule,
    AgendaModule,
    ConversasModule,
    AtendimentoModule,
    WhatsappModule,
    SaudeModule,
  ],
})
export class AppModule {}
