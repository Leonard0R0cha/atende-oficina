import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DB, type Db, type Executor } from '../database/database';
import { clientes } from '../database/schema';

@Injectable()
export class ClientesService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Cliente com os veículos, pelo telefone, dentro da oficina. */
  porTelefone(oficinaId: string, telefone: string, executor: Executor = this.db) {
    return executor.query.clientes.findFirst({
      where: and(eq(clientes.oficinaId, oficinaId), eq(clientes.telefone, telefone)),
      with: { veiculos: true },
    });
  }

  async criar(dados: { oficinaId: string; nome: string; telefone: string }, executor: Executor = this.db) {
    const [cliente] = await executor.insert(clientes).values(dados).returning();
    return { ...cliente!, veiculos: [] };
  }
}
