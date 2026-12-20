import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray } from 'drizzle-orm';
import { DB, type Db } from '../db/database';
import {
  agendamentos,
  clientes,
  oficinas,
  ordensServico,
  servicos,
  type Oficina,
} from '../db/schema';
import { dataLocal, horariosDoDia, somarDias } from './horario';

export class AgendamentoInvalidoError extends Error {}

const ANTECEDENCIA_MINIMA_MS = 60 * 60 * 1000;
const DIAS_BUSCA = 14;

@Injectable()
export class OficinaService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async porSlug(slug: string): Promise<Oficina> {
    const oficina = await this.db.query.oficinas.findFirst({
      where: eq(oficinas.slug, slug),
    });
    if (!oficina) throw new NotFoundException(`Oficina "${slug}" não encontrada`);
    return oficina;
  }

  async porId(id: string): Promise<Oficina> {
    const oficina = await this.db.query.oficinas.findFirst({
      where: eq(oficinas.id, id),
    });
    if (!oficina) throw new NotFoundException('Oficina não encontrada');
    return oficina;
  }

  clientePorTelefone(oficinaId: string, telefone: string) {
    return this.db.query.clientes.findFirst({
      where: and(eq(clientes.oficinaId, oficinaId), eq(clientes.telefone, telefone)),
      with: { veiculos: true },
    });
  }

  /** Ordens de serviço de todos os veículos do cliente, mais recentes primeiro. */
  async ordensDoCliente(oficinaId: string, telefone: string) {
    const cliente = await this.clientePorTelefone(oficinaId, telefone);
    if (!cliente || cliente.veiculos.length === 0) return [];
    return this.db.query.ordensServico.findMany({
      where: and(
        eq(ordensServico.oficinaId, oficinaId),
        inArray(
          ordensServico.veiculoId,
          cliente.veiculos.map((v) => v.id),
        ),
      ),
      with: { veiculo: true },
      orderBy: desc(ordensServico.numero),
    });
  }

  listarServicos(oficinaId: string) {
    return this.db.query.servicos.findMany({
      where: eq(servicos.oficinaId, oficinaId),
      orderBy: asc(servicos.nome),
    });
  }

  listarOrdens(oficinaId: string) {
    return this.db.query.ordensServico.findMany({
      where: eq(ordensServico.oficinaId, oficinaId),
      with: { veiculo: { with: { cliente: true } } },
      orderBy: desc(ordensServico.numero),
    });
  }

  async listarAgendamentos(oficinaId: string, agora = new Date()) {
    return this.db
      .select({
        id: agendamentos.id,
        inicio: agendamentos.inicio,
        cliente: clientes.nome,
        telefone: clientes.telefone,
        servico: servicos.nome,
      })
      .from(agendamentos)
      .innerJoin(clientes, eq(clientes.id, agendamentos.clienteId))
      .innerJoin(servicos, eq(servicos.id, agendamentos.servicoId))
      .where(and(eq(agendamentos.oficinaId, oficinaId), gte(agendamentos.inicio, agora)))
      .orderBy(asc(agendamentos.inicio));
  }

  /**
   * Horários livres. Com `data` (YYYY-MM-DD), só daquele dia; sem ela,
   * os próximos horários a partir de hoje, até `limite`.
   */
  async horariosDisponiveis(
    oficina: Oficina,
    opcoes: { data?: string; limite?: number; agora?: Date } = {},
  ): Promise<Date[]> {
    const agora = opcoes.agora ?? new Date();
    const limite = opcoes.limite ?? 8;
    const minimo = agora.getTime() + ANTECEDENCIA_MINIMA_MS;

    const ocupados = await this.db
      .select({ inicio: agendamentos.inicio })
      .from(agendamentos)
      .where(and(eq(agendamentos.oficinaId, oficina.id), gte(agendamentos.inicio, agora)));
    const ocupadosMs = new Set(ocupados.map((o) => o.inicio.getTime()));

    const dias = opcoes.data
      ? [opcoes.data]
      : Array.from({ length: DIAS_BUSCA }, (_, i) => somarDias(dataLocal(agora), i));

    const livres: Date[] = [];
    for (const dia of dias) {
      for (const h of horariosDoDia(dia, oficina.abreAs, oficina.fechaAs)) {
        if (h.getTime() < minimo || ocupadosMs.has(h.getTime())) continue;
        livres.push(h);
        if (livres.length >= limite) return livres;
      }
    }
    return livres;
  }

  async agendar(entrada: {
    oficina: Oficina;
    telefone: string;
    nome?: string;
    servicoId: string;
    inicio: Date;
    agora?: Date;
  }) {
    const { oficina, telefone, servicoId, inicio } = entrada;
    const agora = entrada.agora ?? new Date();

    const servico = await this.db.query.servicos.findFirst({
      where: and(eq(servicos.id, servicoId), eq(servicos.oficinaId, oficina.id)),
    });
    if (!servico) throw new AgendamentoInvalidoError('Serviço não encontrado.');

    const valido = horariosDoDia(dataLocal(inicio), oficina.abreAs, oficina.fechaAs).some(
      (h) => h.getTime() === inicio.getTime(),
    );
    if (!valido || inicio.getTime() < agora.getTime() + ANTECEDENCIA_MINIMA_MS) {
      throw new AgendamentoInvalidoError(
        'Horário fora do expediente ou muito próximo. Consulte os horários disponíveis.',
      );
    }

    let cliente = await this.clientePorTelefone(oficina.id, telefone);
    if (!cliente) {
      if (!entrada.nome) {
        throw new AgendamentoInvalidoError(
          'Cliente novo: pergunte o nome antes de agendar.',
        );
      }
      const [novo] = await this.db
        .insert(clientes)
        .values({ oficinaId: oficina.id, nome: entrada.nome, telefone })
        .returning();
      cliente = { ...novo!, veiculos: [] };
    }

    try {
      const [agendamento] = await this.db
        .insert(agendamentos)
        .values({ oficinaId: oficina.id, clienteId: cliente.id, servicoId, inicio })
        .returning();
      return { agendamento: agendamento!, servico, cliente };
    } catch (erro) {
      if (violouUnicidade(erro)) {
        throw new AgendamentoInvalidoError('Esse horário acabou de ser ocupado.');
      }
      throw erro;
    }
  }
}

function violouUnicidade(erro: unknown): boolean {
  // 23505 = unique_violation no Postgres; o drizzle embrulha o erro original em `cause`.
  for (let e: unknown = erro; e && typeof e === 'object'; e = (e as { cause?: unknown }).cause) {
    if ((e as { code?: string }).code === '23505') return true;
  }
  return false;
}
