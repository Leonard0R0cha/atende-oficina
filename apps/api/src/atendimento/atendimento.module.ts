import type Anthropic from '@anthropic-ai/sdk';
import { Module } from '@nestjs/common';
import { AgendaModule } from '../agenda/agenda.module';
import { AgendaService } from '../agenda/agenda.service';
import { ClientesModule } from '../clientes/clientes.module';
import { ClientesService } from '../clientes/clientes.service';
import { ENV, type Env } from '../config/env';
import { ConversasModule } from '../conversas/conversas.module';
import { CLIENTE_IA } from '../ia/ia.module';
import { OficinasModule } from '../oficinas/oficinas.module';
import { OrdensModule } from '../ordens/ordens.module';
import { ASSISTENTE, type Assistente } from './assistente/assistente';
import { ClaudeAssistente } from './assistente/claude.assistente';
import { SimuladoAssistente } from './assistente/simulado.assistente';
import { AtendimentoService } from './atendimento.service';

@Module({
  imports: [AgendaModule, ClientesModule, ConversasModule, OficinasModule, OrdensModule],
  providers: [
    {
      provide: ASSISTENTE,
      inject: [ENV, CLIENTE_IA, AgendaService, ClientesService],
      useFactory: (env: Env, ia: Anthropic | null, agenda: AgendaService, clientes: ClientesService): Assistente =>
        ia ? new ClaudeAssistente(ia, env.CLAUDE_MODEL) : new SimuladoAssistente(agenda, clientes),
    },
    AtendimentoService,
  ],
  exports: [ASSISTENTE],
})
export class AtendimentoModule {}
