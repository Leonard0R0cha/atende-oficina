import { Controller, Get, Param } from '@nestjs/common';
import type { Oficina } from '../database/schema';
import { OficinaPorSlugPipe } from '../oficinas/oficina-por-slug.pipe';
import { AgendaService } from './agenda.service';

@Controller('api/oficinas/:slug')
export class AgendaController {
  constructor(private readonly agenda: AgendaService) {}

  @Get('agendamentos')
  agendamentos(@Param('slug', OficinaPorSlugPipe) oficina: Oficina) {
    return this.agenda.listarAgendamentos(oficina.id);
  }

  @Get('servicos')
  servicos(@Param('slug', OficinaPorSlugPipe) oficina: Oficina) {
    return this.agenda.listarServicos(oficina.id);
  }
}
