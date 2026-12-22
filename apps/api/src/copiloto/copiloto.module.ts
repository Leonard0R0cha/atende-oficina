import type Anthropic from '@anthropic-ai/sdk';
import { Module } from '@nestjs/common';
import { AgendaModule } from '../agenda/agenda.module';
import { AgendaService } from '../agenda/agenda.service';
import { ENV, type Env } from '../config/env';
import { EstoqueModule } from '../estoque/estoque.module';
import { EstoqueService } from '../estoque/estoque.service';
import { CLIENTE_IA } from '../ia/ia.module';
import { OficinasModule } from '../oficinas/oficinas.module';
import { OrcamentosModule } from '../orcamentos/orcamentos.module';
import { OrdensModule } from '../ordens/ordens.module';
import { OrdensService } from '../ordens/ordens.service';
import { ClaudeCopiloto } from './claude.copiloto';
import { CopilotoController } from './copiloto.controller';
import { COPILOTO, type Copiloto } from './copiloto';
import { CopilotoService } from './copiloto.service';
import { SimuladoCopiloto } from './simulado.copiloto';

@Module({
  imports: [AgendaModule, EstoqueModule, OficinasModule, OrcamentosModule, OrdensModule],
  controllers: [CopilotoController],
  providers: [
    {
      provide: COPILOTO,
      inject: [ENV, CLIENTE_IA, EstoqueService, OrdensService, AgendaService],
      useFactory: (env: Env, ia: Anthropic | null, estoque: EstoqueService, ordens: OrdensService, agenda: AgendaService): Copiloto =>
        ia ? new ClaudeCopiloto(ia, env.CLAUDE_MODEL) : new SimuladoCopiloto(estoque, ordens, agenda),
    },
    CopilotoService,
  ],
  exports: [COPILOTO],
})
export class CopilotoModule {}
