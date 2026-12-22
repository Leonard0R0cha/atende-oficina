import { z } from 'zod';
import type { AgendaService } from '../agenda/agenda.service';
import { formatarReais } from '../comum/dinheiro';
import { formatarHorario } from '../comum/tempo';
import type { Oficina, Peca, StatusOrdem } from '../database/schema';
import type { EstoqueService } from '../estoque/estoque.service';
import { ferramenta, type Ferramenta } from '../ia/ferramenta';
import { OrcamentoInvalidoError, itemPedido, type OrcamentosService, type Rascunho } from '../orcamentos/orcamentos.service';
import type { OrdensService } from '../ordens/ordens.service';

export interface DependenciasCopiloto {
  estoque: EstoqueService;
  ordens: OrdensService;
  agenda: AgendaService;
  orcamentos: OrcamentosService;
}

export const STATUS_INTERNO: Record<StatusOrdem, string> = {
  aguardando_aprovacao: 'aguardando aprovação do cliente',
  em_andamento: 'em andamento',
  aguardando_peca: 'aguardando peça',
  pronto: 'pronto para retirada',
  entregue: 'entregue',
};

export const linhaDaPeca = (p: Peca) =>
  `${p.codigo} | ${p.descricao} ${p.marca} | serve: ${p.aplicacao} | ${p.quantidade === 0 ? 'SEM ESTOQUE' : `${p.quantidade} em estoque`} | ${formatarReais(p.precoCentavos)} | ${p.localizacao}`;

/**
 * Ferramentas do assistente interno. Ao contrário do assistente do WhatsApp, ele
 * enxerga todas as ordens da oficina: quem usa é a equipe, no painel.
 * Montar orçamento só cria um rascunho; quem envia ao cliente é a pessoa, no painel.
 */
export function criarFerramentasCopiloto(deps: DependenciasCopiloto, ctx: { oficina: Oficina }) {
  const { oficina } = ctx;
  let rascunho: Rascunho | undefined;

  const ferramentas: Ferramenta[] = [
    ferramenta({
      nome: 'buscar_pecas',
      descricao:
        'Procura peças no estoque da oficina por nome, marca, carro compatível ou código. Devolve quantidade, preço, prateleira e o id usado no orçamento. Inclua o modelo do carro no termo para filtrar (ex.: "pastilha onix").',
      esquema: z.object({ termo: z.string().min(2).describe('Ex.: "pastilha de freio onix", "filtro de óleo gol"') }),
      async executar({ termo }) {
        const pecas = await deps.estoque.buscar(oficina.id, termo);
        if (pecas.length === 0) return `Nenhuma peça encontrada para "${termo}".`;
        return pecas.map((p) => `${linhaDaPeca(p)} [id: ${p.id}]`).join('\n');
      },
    }),

    ferramenta({
      nome: 'consultar_ordens',
      descricao: 'Procura ordens de serviço da oficina pelo número da OS, placa, modelo do carro ou nome do cliente.',
      esquema: z.object({ termo: z.string().min(1).describe('Ex.: "1043", "QWE4R56", "Maria", "onix"') }),
      async executar({ termo }) {
        const ordens = await deps.ordens.buscar(oficina.id, termo);
        if (ordens.length === 0) return `Nenhuma ordem de serviço encontrada para "${termo}".`;
        return ordens
          .map((o) =>
            [
              `OS #${o.numero} | ${o.veiculo.modelo} placa ${o.veiculo.placa} | cliente ${o.veiculo.cliente.nome}`,
              `status: ${STATUS_INTERNO[o.status]}`,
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
      descricao: 'Catálogo de serviços (mão de obra) com preço e o id usado no orçamento.',
      esquema: z.object({}),
      async executar() {
        const servicos = await deps.agenda.listarServicos(oficina.id);
        return servicos.map((s) => `${s.nome} - ${formatarReais(s.precoCentavos)}. ${s.descricao} [id: ${s.id}]`).join('\n');
      },
    }),

    ferramenta({
      nome: 'montar_orcamento',
      descricao:
        'Monta o rascunho de orçamento de uma OS com peças do estoque e serviços do catálogo. Os preços vêm do sistema. O rascunho aparece no painel para a pessoa revisar e enviar ao cliente; esta ferramenta não envia nada.',
      esquema: z.object({
        ordem_numero: z.number().int().describe('Número da OS, ex.: 1043'),
        itens: z.array(itemPedido).min(1).max(30).describe('Peças (tipo "peca", id de buscar_pecas) e serviços (tipo "servico", id de listar_servicos)'),
      }),
      async executar({ ordem_numero, itens }) {
        const ordem = await deps.ordens.porNumero(oficina.id, ordem_numero);
        if (!ordem) return `Não existe OS #${ordem_numero} nesta oficina.`;
        try {
          rascunho = await deps.orcamentos.montar(oficina.id, itens, ordem.id);
        } catch (erro) {
          if (erro instanceof OrcamentoInvalidoError) return `Não foi possível montar: ${erro.message}`;
          throw erro;
        }
        return [
          `Rascunho da OS #${ordem.numero} (${ordem.veiculo.modelo}, ${ordem.veiculo.cliente.nome}):`,
          ...rascunho.itens.map((i) => `- ${i.quantidade}x ${i.descricao}: ${formatarReais(i.subtotalCentavos)}`),
          `Total: ${formatarReais(rascunho.totalCentavos)}`,
          ...rascunho.avisos.map((a) => `Atenção: ${a}`),
          'O rascunho já está no painel para revisão e envio.',
        ].join('\n');
      },
    }),
  ];

  return { ferramentas, rascunho: () => rascunho };
}
