import { Controller, Get, Param } from '@nestjs/common';
import type { Oficina } from '../database/schema';
import { OficinaPorSlugPipe } from '../oficinas/oficina-por-slug.pipe';
import { OrdensService } from './ordens.service';

@Controller('api/oficinas/:slug/ordens')
export class OrdensController {
  constructor(private readonly ordens: OrdensService) {}

  @Get()
  listar(@Param('slug', OficinaPorSlugPipe) oficina: Oficina) {
    return this.ordens.listar(oficina.id);
  }
}
