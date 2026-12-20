import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { ClientesService } from '../clientes/clientes.service';
import { DB, type Db } from '../database/database';
import { ordensServico } from '../database/schema';

@Injectable()
export class OrdensService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clientes: ClientesService,
  ) {}

  /** Ordens de serviço de todos os veículos do cliente, mais recentes primeiro. */
  async doCliente(oficinaId: string, telefone: string) {
    const cliente = await this.clientes.porTelefone(oficinaId, telefone);
    if (!cliente || cliente.veiculos.length === 0) return [];
    return this.db.query.ordensServico.findMany({
      where: and(
        eq(ordensServico.oficinaId, oficinaId),
        inArray(ordensServico.veiculoId, cliente.veiculos.map((v) => v.id)),
      ),
      with: { veiculo: true },
      orderBy: desc(ordensServico.numero),
    });
  }

  listar(oficinaId: string) {
    return this.db.query.ordensServico.findMany({
      where: eq(ordensServico.oficinaId, oficinaId),
      with: { veiculo: { with: { cliente: true } } },
      orderBy: desc(ordensServico.numero),
    });
  }
}
