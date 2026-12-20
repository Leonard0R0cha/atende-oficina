import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte } from 'drizzle-orm';
import { ClientesService } from '../clientes/clientes.service';
import { dataLocal, somarDias } from '../comum/tempo';
import { DB, type Db } from '../database/database';
import { agendamentos, clientes, servicos, type Oficina } from '../database/schema';
import { horariosDoDia } from './grade';

/** Erro de regra de negócio: a mensagem vai para o cliente (via assistente). */
export class AgendamentoInvalidoError extends Error {}

const ANTECEDENCIA_MINIMA_MS = 60 * 60 * 1000;
const DIAS_BUSCA = 14;

@Injectable()
export class AgendaService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly clientes: ClientesService,
  ) {}

  listarServicos(oficinaId: string) {
    return this.db.query.servicos.findMany({
      where: eq(servicos.oficinaId, oficinaId),
      orderBy: asc(servicos.nome),
    });
  }

  listarAgendamentos(oficinaId: string, agora = new Date()) {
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

    const naGrade = horariosDoDia(dataLocal(inicio), oficina.abreAs, oficina.fechaAs).some(
      (h) => h.getTime() === inicio.getTime(),
    );
    if (!naGrade || inicio.getTime() < agora.getTime() + ANTECEDENCIA_MINIMA_MS) {
      throw new AgendamentoInvalidoError(
        'Horário fora do expediente ou muito próximo. Consulte os horários disponíveis.',
      );
    }

    try {
      // Cliente novo e agendamento entram juntos: se o horário já estiver
      // ocupado, o cadastro também é desfeito.
      return await this.db.transaction(async (tx) => {
        let cliente = await this.clientes.porTelefone(oficina.id, telefone, tx);
        if (!cliente) {
          if (!entrada.nome) {
            throw new AgendamentoInvalidoError('Cliente novo: pergunte o nome antes de agendar.');
          }
          cliente = await this.clientes.criar({ oficinaId: oficina.id, nome: entrada.nome, telefone }, tx);
        }
        const [agendamento] = await tx
          .insert(agendamentos)
          .values({ oficinaId: oficina.id, clienteId: cliente.id, servicoId, inicio })
          .returning();
        return { agendamento: agendamento!, servico, cliente };
      });
    } catch (erro) {
      if (violouUnicidade(erro)) throw new AgendamentoInvalidoError('Esse horário acabou de ser ocupado.');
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
