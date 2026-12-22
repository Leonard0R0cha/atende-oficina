import type { AgendaService } from '../agenda/agenda.service';
import { normalizar } from '../comum/busca';
import { formatarReais } from '../comum/dinheiro';
import type { EstoqueService } from '../estoque/estoque.service';
import { usarFerramenta } from '../ia/ferramenta';
import type { ItemPedido } from '../orcamentos/orcamentos.service';
import type { OrdensService } from '../ordens/ordens.service';
import type { ContextoCopiloto, Copiloto, RespostaCopiloto } from './copiloto';
import { STATUS_INTERNO } from './ferramentas-copiloto';

/** Peças que o simulado reconhece no relato do mecânico. */
const PECAS_CONHECIDAS: { padrao: RegExp; termo: string }[] = [
  { padrao: /pastilha/, termo: 'pastilha' },
  { padrao: /disco/, termo: 'disco freio' },
  { padrao: /filtro de ar|filtro do ar/, termo: 'filtro ar motor' },
  { padrao: /cabine/, termo: 'filtro cabine' },
  { padrao: /vela/, termo: 'vela' },
  { padrao: /amortecedor/, termo: 'amortecedor' },
  { padrao: /embreagem/, termo: 'embreagem' },
  { padrao: /bomba/, termo: 'bomba combustivel' },
];

/** Mão de obra que acompanha o relato. */
const SERVICOS_CONHECIDOS: { padrao: RegExp; nome: string }[] = [
  { padrao: /pastilha/, nome: 'Troca de pastilhas de freio' },
  { padrao: /oleo/, nome: 'Troca de óleo e filtro' },
  { padrao: /alinhamento|balanceamento|desalinhad/, nome: 'Alinhamento e balanceamento' },
  { padrao: /revisao/, nome: 'Revisão completa' },
  { padrao: /diagnostico|scanner|injecao|luz/, nome: 'Diagnóstico eletrônico' },
  { padrao: /ar.condicionado|cabine/, nome: 'Higienização do ar-condicionado' },
];

const MARCAS = new Set(['vw', 'volkswagen', 'chevrolet', 'gm', 'hyundai', 'fiat', 'ford', 'toyota', 'honda', 'renault']);
const PLACA = /\b([a-z]{3}\d[a-z0-9]\d{2})\b/;

/** "Chevrolet Onix 1.0 Turbo" -> "onix": a palavra que identifica o modelo no estoque. */
function modeloChave(modelo: string): string {
  return normalizar(modelo).split(/\s+/).find((p) => p.length >= 3 && !MARCAS.has(p) && !/\d/.test(p)) ?? '';
}

const AJUDA = [
  'Posso consultar o estoque, as ordens de serviço e montar orçamentos. Exemplos:',
  '- "Tem pastilha de freio do Onix?"',
  '- "Situação da OS 1044"',
  '- "Orçamento da OS 1043: pastilha dianteira gasta e disco empenado"',
].join('\n');

/**
 * Assistente interno sem IA, para a demo rodar sem chave de API. Reconhece
 * perguntas de estoque, de OS e pedidos de orçamento por palavra-chave, e usa os
 * mesmos serviços e a mesma ferramenta de orçamento que a versão com IA.
 */
export class SimuladoCopiloto implements Copiloto {
  readonly nome = 'simulado' as const;

  constructor(
    private readonly estoque: EstoqueService,
    private readonly ordens: OrdensService,
    private readonly agenda: AgendaService,
  ) {}

  async responder(ctx: ContextoCopiloto): Promise<RespostaCopiloto> {
    const ultima = [...ctx.mensagens].reverse().find((m) => m.papel === 'equipe');
    const texto = normalizar(ultima?.texto ?? '');
    const numeroOs = /\b(\d{4})\b/.exec(texto)?.[1];
    const placa = PLACA.exec(texto)?.[1];

    if (/orcamento|orcar|monta/.test(texto)) return this.orcamento(ctx, texto, numeroOs, placa);
    if (numeroOs || placa || /\bos\b|ordem|situacao|status|pronto/.test(texto)) return this.consultarOrdens(ctx, numeroOs ?? placa ?? texto);
    if (/tem |estoque|peca|pastilha|filtro|disco|vela|oleo|amortecedor|embreagem|bomba|quanto/.test(texto)) {
      return this.consultarEstoque(ctx, ultima?.texto ?? '');
    }
    return { texto: AJUDA, ferramentasUsadas: [] };
  }

  private async consultarEstoque(ctx: ContextoCopiloto, termo: string): Promise<RespostaCopiloto> {
    const pecas = await this.estoque.buscar(ctx.oficina.id, termo);
    if (pecas.length === 0) return { texto: 'Não achei essa peça no estoque. Tente com outro nome ou com o modelo do carro.', ferramentasUsadas: ['buscar_pecas'] };
    const linhas = pecas.map(
      (p) =>
        `- ${p.descricao} ${p.marca} (${p.codigo}), serve em ${p.aplicacao}: ${p.quantidade === 0 ? 'sem estoque' : `${p.quantidade} na ${p.localizacao}`}, ${formatarReais(p.precoCentavos)}`,
    );
    return { texto: ['Encontrei no estoque:', ...linhas].join('\n'), ferramentasUsadas: ['buscar_pecas'] };
  }

  private async consultarOrdens(ctx: ContextoCopiloto, termo: string): Promise<RespostaCopiloto> {
    const ordens = await this.ordens.buscar(ctx.oficina.id, termo);
    if (ordens.length === 0) return { texto: 'Não achei ordem de serviço com isso. Informe o número da OS, a placa ou o nome do cliente.', ferramentasUsadas: ['consultar_ordens'] };
    const linhas = ordens.map(
      (o) => `- OS #${o.numero}, ${o.veiculo.modelo} (${o.veiculo.placa}) de ${o.veiculo.cliente.nome}: ${STATUS_INTERNO[o.status]}. ${o.descricao} ${formatarReais(o.valorCentavos)}.`,
    );
    return { texto: linhas.join('\n'), ferramentasUsadas: ['consultar_ordens'] };
  }

  private async orcamento(ctx: ContextoCopiloto, texto: string, numeroOs?: string, placa?: string): Promise<RespostaCopiloto> {
    const achadas = numeroOs || placa ? await this.ordens.buscar(ctx.oficina.id, numeroOs ?? placa!) : [];
    const ordem = achadas.length === 1 ? achadas[0] : undefined;
    if (!ordem) {
      return {
        texto: 'Para montar o orçamento, me diga o número da OS ou a placa. Exemplo: "orçamento da OS 1043: pastilha dianteira gasta".',
        ferramentasUsadas: [],
      };
    }

    const usadas: string[] = [];
    const itens: ItemPedido[] = [];
    const naoAchei: string[] = [];
    const modelo = modeloChave(ordem.veiculo.modelo);

    for (const { padrao, termo } of PECAS_CONHECIDAS) {
      if (!padrao.test(texto)) continue;
      usadas.push('buscar_pecas');
      const [peca] = await this.estoque.buscar(ctx.oficina.id, `${termo} ${modelo}`);
      if (peca && normalizar(peca.aplicacao).includes(modelo)) itens.push({ tipo: 'peca', id: peca.id, quantidade: 1 });
      else naoAchei.push(termo);
    }

    const servicos = await this.agenda.listarServicos(ctx.oficina.id);
    for (const { padrao, nome } of SERVICOS_CONHECIDOS) {
      const servico = servicos.find((s) => s.nome === nome);
      if (padrao.test(texto) && servico && !itens.some((i) => i.id === servico.id)) {
        usadas.push('listar_servicos');
        itens.push({ tipo: 'servico', id: servico.id, quantidade: 1 });
      }
    }

    if (itens.length === 0) {
      return {
        texto: `Não reconheci peças ou serviços nesse relato da OS #${ordem.numero}. Diga o que precisa trocar, por exemplo: "pastilha dianteira e disco".`,
        ferramentasUsadas: usadas,
      };
    }

    const resumo = await usarFerramenta(ctx.ferramentas, 'montar_orcamento').executar({ ordem_numero: ordem.numero, itens });
    usadas.push('montar_orcamento');
    const falta = naoAchei.length ? `\nNão encontrei para o ${ordem.veiculo.modelo}: ${naoAchei.join(', ')}.` : '';
    return { texto: `${resumo}${falta}`, ferramentasUsadas: [...new Set(usadas)] };
  }
}
