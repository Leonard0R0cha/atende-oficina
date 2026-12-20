import Anthropic from '@anthropic-ai/sdk';
import { Module } from '@nestjs/common';
import { AgendaModule } from '../agenda/agenda.module';
import { AgendaService } from '../agenda/agenda.service';
import { ClientesModule } from '../clientes/clientes.module';
import { ClientesService } from '../clientes/clientes.service';
import { ENV, type Env } from '../config/env';
import { ConversasModule } from '../conversas/conversas.module';
import { OficinasModule } from '../oficinas/oficinas.module';
import { OrdensModule } from '../ordens/ordens.module';
import { ASSISTENTE, type Assistente } from './assistente/assistente';
import { ClaudeAssistente } from './assistente/claude.assistente';
import { SimuladoAssistente } from './assistente/simulado.assistente';
import { AtendimentoService, RELOGIO } from './atendimento.service';

/** Uma resposta de chat não pode prender o worker por minutos. */
const TIMEOUT_IA_MS = 60_000;

@Module({
  imports: [AgendaModule, ClientesModule, ConversasModule, OficinasModule, OrdensModule],
  providers: [
    {
      provide: ASSISTENTE,
      inject: [ENV, AgendaService, ClientesService],
      useFactory: (env: Env, agenda: AgendaService, clientes: ClientesService): Assistente =>
        env.ASSISTENTE === 'claude'
          ? new ClaudeAssistente(new Anthropic({ timeout: TIMEOUT_IA_MS, maxRetries: 2 }), env.CLAUDE_MODEL)
          : new SimuladoAssistente(agenda, clientes),
    },
    { provide: RELOGIO, useValue: () => new Date() },
    AtendimentoService,
  ],
  exports: [ASSISTENTE],
})
export class AtendimentoModule {}
