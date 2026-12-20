import { Controller, Get, Inject, Param } from '@nestjs/common';
import { ENV, type Env } from '../config/env';
import type { Oficina } from '../database/schema';
import { OficinaPorSlugPipe } from './oficina-por-slug.pipe';

@Controller('api/oficinas/:slug')
export class OficinasController {
  constructor(@Inject(ENV) private readonly env: Env) {}

  @Get()
  dados(@Param('slug', OficinaPorSlugPipe) oficina: Oficina) {
    return { ...oficina, assistente: this.env.ASSISTENTE };
  }
}
