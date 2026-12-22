import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { ClientesService } from '../clientes/clientes.service';
import { palavrasDaBusca, semAcento } from '../comum/busca';
import { DB, type Db, type Executor } from '../database/database';
import { clientes, ordensServico, veiculos } from '../database/schema';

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

  /** Ordem com veículo e cliente, só se for desta oficina. */
  porId(oficinaId: string, id: string, executor: Executor = this.db) {
    return executor.query.ordensServico.findFirst({
      where: and(eq(ordensServico.oficinaId, oficinaId), eq(ordensServico.id, id)),
      with: { veiculo: { with: { cliente: true } } },
    });
  }

  porNumero(oficinaId: string, numero: number) {
    return this.db.query.ordensServico.findFirst({
      where: and(eq(ordensServico.oficinaId, oficinaId), eq(ordensServico.numero, numero)),
      with: { veiculo: { with: { cliente: true } } },
    });
  }

  /** Busca por número da OS, placa, modelo ou nome do cliente. Todas as palavras precisam bater. */
  async buscar(oficinaId: string, termo: string) {
    const palavras = palavrasDaBusca(termo);
    if (palavras.length === 0) return [];
    const texto = semAcento(
      sql`${ordensServico.numero}::text || ' ' || ${veiculos.placa} || ' ' || ${veiculos.modelo} || ' ' || ${clientes.nome}`,
    );
    const achadas = await this.db
      .select({ id: ordensServico.id })
      .from(ordensServico)
      .innerJoin(veiculos, eq(veiculos.id, ordensServico.veiculoId))
      .innerJoin(clientes, eq(clientes.id, veiculos.clienteId))
      .where(and(eq(ordensServico.oficinaId, oficinaId), ...palavras.map((p) => sql`${texto} like ${`%${p}%`}`)))
      .limit(10);
    if (achadas.length === 0) return [];
    return this.db.query.ordensServico.findMany({
      where: inArray(ordensServico.id, achadas.map((a) => a.id)),
      with: { veiculo: { with: { cliente: true } } },
      orderBy: desc(ordensServico.numero),
    });
  }
}
