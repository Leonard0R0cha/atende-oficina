import { z } from 'zod';
import { AgendamentoInvalidoError, type AgendaService } from '../../agenda/agenda.service';
import { formatarReais } from '../../comum/dinheiro';
import { formatarHorario } from '../../comum/tempo';
import type { ConversasService } from '../../conversas/conversas.service';
import type { Conversa, Oficina, StatusOrdem } from '../../database/schema';
import type { OrdensService } from '../../ordens/ordens.service';

/**
 * Ferramenta que o assistente pode usar. Fica independente do SDK da
 * Anthropic para que o assistente simulado e os testes usem as mesmas regras.
 */
export interface Ferramenta<E extends z.ZodType = z.ZodType> {
  nome: string;
  descricao: string;
  esquema: E;
  executar(entrada: z.infer<E>): Promise<string>;
}

export interface DependenciasFerramentas {
  ordens: OrdensService;
  agenda: AgendaService;
  conversas: ConversasService;
}

const ROTULO_STATUS: Record<StatusOrdem, string> = {
  aguardando_aprovacao: 'aguardando sua aprovação do orçamento',
  em_andamento: 'em andamento',
  aguardando_peca: 'aguardando peça',
  pronto: 'pronto para retirada',
  entregue: 'entregue',
};

function ferramenta<E extends z.ZodType>(f: Ferramenta<E>): Ferramenta {
  return f as unknown as Ferramenta;
}

/**
 * Monta as ferramentas para uma conversa. O telefone vem da conversa,
 * nunca do modelo: o cliente só enxerga as próprias ordens de serviço.
 */
export function criarFerramentas(
  deps: DependenciasFerramentas,
  ctx: { oficina: Oficina; conversa: Conversa; agora?: () => Date },
): Ferramenta[] {
  const { oficina, conversa } = ctx;
  const agora = ctx.agora ?? (() => new Date());

  return [
    ferramenta({
      nome: 'consultar_ordens_de_servico',
      descricao:
        'Lista as ordens de serviço do cliente desta conversa (status, veículo, valor e previsão). Use quando perguntarem do carro, do orçamento ou se já está pronto.',
      esquema: z.object({}),
      async executar() {
        const ordens = await deps.ordens.doCliente(oficina.id, conversa.telefone);
        if (ordens.length === 0) return 'Nenhuma ordem de serviço encontrada para este telefone.';
        return ordens
          .map((o) =>
            [
              `OS #${o.numero} - ${o.veiculo.modelo} (placa ${o.veiculo.placa})`,
              `status: ${ROTULO_STATUS[o.status]}`,
              `serviço: ${o.descricao}`,
              `valor: ${formatarReais(o.valorCentavos)}`,
              o.previsao ? `previsão: ${formatarHorario(o.previsao)}` : null,
            ]
              .filter(Boolean)
              .join(' | '),
          )
          .join('\n');
      },
    }),

    ferramenta({
      nome: 'listar_servicos',
      descricao:
        'Catálogo de serviços com preço, duração e o id usado para agendar. Use para passar valores; nunca invente preço.',
      esquema: z.object({}),
      async executar() {
        const servicos = await deps.agenda.listarServicos(oficina.id);
        return servicos
          .map((s) => `${s.nome} - ${formatarReais(s.precoCentavos)} (~${s.duracaoMin} min). ${s.descricao} [id: ${s.id}]`)
          .join('\n');
      },
    }),

    ferramenta({
      nome: 'horarios_disponiveis',
      descricao:
        'Horários livres para agendamento. Sem data, devolve os próximos horários; com data (YYYY-MM-DD), só daquele dia.',
      esquema: z.object({
        data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Dia desejado no formato YYYY-MM-DD'),
      }),
      async executar({ data }) {
        const horarios = await deps.agenda.horariosDisponiveis(oficina, { data, agora: agora() });
        if (horarios.length === 0) return 'Sem horários livres nesse período.';
        return horarios.map((h) => `${formatarHorario(h)} [inicio: ${h.toISOString()}]`).join('\n');
      },
    }),

    ferramenta({
      nome: 'agendar_servico',
      descricao:
        'Agenda um serviço. Antes, confirme com o cliente o serviço e o horário. Se for cliente novo, informe o nome dele.',
      esquema: z.object({
        servico_id: z.string().uuid().describe('id do serviço, de listar_servicos'),
        inicio: z.string().datetime({ offset: true }).describe('valor "inicio" de horarios_disponiveis'),
        nome_cliente: z.string().min(2).optional().describe('obrigatório se o cliente ainda não tiver cadastro'),
      }),
      async executar({ servico_id, inicio, nome_cliente }) {
        try {
          const { servico, cliente } = await deps.agenda.agendar({
            oficina,
            telefone: conversa.telefone,
            nome: nome_cliente,
            servicoId: servico_id,
            inicio: new Date(inicio),
            agora: agora(),
          });
          return `Agendado: ${servico.nome} para ${cliente.nome} em ${formatarHorario(new Date(inicio))}.`;
        } catch (erro) {
          if (erro instanceof AgendamentoInvalidoError) return `Não foi possível agendar: ${erro.message}`;
          throw erro;
        }
      },
    }),

    ferramenta({
      nome: 'transferir_para_atendente',
      descricao:
        'Passa a conversa para um atendente humano. Use quando o cliente pedir, reclamar, aprovar orçamento, ou quando o assunto fugir do que as outras ferramentas resolvem (garantia, negociação de valor, problema grave).',
      esquema: z.object({ motivo: z.string().describe('Resumo curto para o atendente') }),
      async executar({ motivo }) {
        await deps.conversas.definirModo(conversa, 'humano', motivo);
        return 'Conversa transferida. Avise o cliente que um atendente vai responder em breve.';
      },
    }),
  ];
}
