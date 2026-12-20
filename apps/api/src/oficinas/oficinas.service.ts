import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DB, type Db } from '../database/database';
import { oficinas, type Oficina } from '../database/schema';

@Injectable()
export class OficinasService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async porSlug(slug: string): Promise<Oficina> {
    const oficina = await this.db.query.oficinas.findFirst({ where: eq(oficinas.slug, slug) });
    if (!oficina) throw new NotFoundException(`Oficina "${slug}" não encontrada`);
    return oficina;
  }

  async porId(id: string): Promise<Oficina> {
    const oficina = await this.db.query.oficinas.findFirst({ where: eq(oficinas.id, id) });
    if (!oficina) throw new NotFoundException('Oficina não encontrada');
    return oficina;
  }
}
