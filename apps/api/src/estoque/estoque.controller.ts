import { Controller, Get, Param, Query } from '@nestjs/common';
import type { Oficina } from '../database/schema';
import { OficinaPorSlugPipe } from '../oficinas/oficina-por-slug.pipe';
import { EstoqueService } from './estoque.service';

@Controller('api/oficinas/:slug/pecas')
export class EstoqueController {
  constructor(private readonly estoque: EstoqueService) {}

  @Get()
  listar(@Param('slug', OficinaPorSlugPipe) oficina: Oficina, @Query('busca') busca?: string) {
    return busca?.trim() ? this.estoque.buscar(oficina.id, busca.slice(0, 200), 20) : this.estoque.listar(oficina.id);
  }
}
