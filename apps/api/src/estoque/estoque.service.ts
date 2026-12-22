import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { palavrasDaBusca, semAcento } from '../comum/busca';
import { DB, type Db, type Executor } from '../database/database';
import { pecas, type Peca } from '../database/schema';

@Injectable()
export class EstoqueService {
  constructor(@Inject(DB) private readonly db: Db) {}

  listar(oficinaId: string): Promise<Peca[]> {
    return this.db.query.pecas.findMany({ where: eq(pecas.oficinaId, oficinaId), orderBy: asc(pecas.descricao) });
  }

  /**
   * Busca por palavras em descrição, marca, aplicação e código, sem diferenciar acento.
   * Devolve as peças que acertam mais palavras: "pastilha onix" traz a pastilha
   * do Onix, e não o disco do Onix nem a pastilha do Gol.
   */
  async buscar(oficinaId: string, termo: string, limite = 8): Promise<Peca[]> {
    const palavras = palavrasDaBusca(termo);
    if (palavras.length === 0) return [];

    const texto = semAcento(sql`${pecas.descricao} || ' ' || ${pecas.marca} || ' ' || ${pecas.aplicacao} || ' ' || ${pecas.codigo}`);
    const acertos = sql<number>`(${sql.join(
      palavras.map((p) => sql`(case when ${texto} like ${`%${p}%`} then 1 else 0 end)`),
      sql` + `,
    )})`;

    const linhas = await this.db
      .select({ peca: pecas, acertos })
      .from(pecas)
      .where(and(eq(pecas.oficinaId, oficinaId), sql`${acertos} > 0`))
      .orderBy(desc(acertos), asc(pecas.descricao))
      .limit(30);

    const melhor = Number(linhas[0]?.acertos ?? 0);
    return linhas.filter((l) => Number(l.acertos) === melhor).slice(0, limite).map((l) => l.peca);
  }

  porIds(oficinaId: string, ids: string[], executor: Executor = this.db): Promise<Peca[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return executor.query.pecas.findMany({ where: and(eq(pecas.oficinaId, oficinaId), inArray(pecas.id, ids)) });
  }
}
