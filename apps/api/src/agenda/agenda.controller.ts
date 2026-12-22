import { Controller, Get, Inject, Param } from '@nestjs/common';
import { RELOGIO, type Relogio } from '../comum/relogio';
import type { Oficina } from '../database/schema';
import { OficinaPorSlugPipe } from '../oficinas/oficina-por-slug.pipe';
import { AgendaService } from './agenda.service';

@Controller('api/oficinas/:slug')
export class AgendaController {
  constructor(
    private readonly agenda: AgendaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  @Get('agendamentos')
  agendamentos(@Param('slug', OficinaPorSlugPipe) oficina: Oficina) {
    return this.agenda.listarAgendamentos(oficina.id, this.relogio());
  }

  @Get('servicos')
  servicos(@Param('slug', OficinaPorSlugPipe) oficina: Oficina) {
    return this.agenda.listarServicos(oficina.id);
  }
}
