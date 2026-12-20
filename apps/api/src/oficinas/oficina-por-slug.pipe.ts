import { Injectable, type PipeTransform } from '@nestjs/common';
import type { Oficina } from '../database/schema';
import { OficinasService } from './oficinas.service';

/**
 * Troca o `:slug` da rota pela oficina (404 se não existir).
 * Uso: `@Param('slug', OficinaPorSlugPipe) oficina: Oficina`.
 * É o ponto onde a requisição ganha o tenant; tudo abaixo filtra por `oficina.id`.
 */
@Injectable()
export class OficinaPorSlugPipe implements PipeTransform<string, Promise<Oficina>> {
  constructor(private readonly oficinas: OficinasService) {}

  transform(slug: string): Promise<Oficina> {
    return this.oficinas.porSlug(slug);
  }
}
