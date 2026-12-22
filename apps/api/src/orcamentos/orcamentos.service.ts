import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { formatarReais } from '../comum/dinheiro';
import { ConversasService } from '../conversas/conversas.service';
import { DB, type Db } from '../database/database';
import { orcamentos, ordensServico, servicos, type ItemOrcamento, type Oficina, type Orcamento } from '../database/schema';
import { EstoqueService } from '../estoque/estoque.service';
import { OrdensService } from '../ordens/ordens.service';

export class OrcamentoInvalidoError extends Error {}

export const itemPedido = z.object({
  tipo: z.enum(['peca', 'servico']),
  id: z.string().uuid(),
  quantidade: z.number().int().min(1).max(99),
});
export type ItemPedido = z.infer<typeof itemPedido>;

export interface ItemRascunho extends ItemOrcamento {
  subtotalCentavos: number;
  /** Só para peças: quanto tem na prateleira agora. */
  emEstoque?: number;
}

export interface Rascunho {
  ordem: { id: string; numero: number; cliente: string; veiculo: string; placa: string } | null;
  itens: ItemRascunho[];
  totalCentavos: number;
  avisos: string[];
}

type OrdemCompleta = NonNullable<Awaited<ReturnType<OrdensService['porId']>>>;

/** Mensagem de WhatsApp com o orçamento, no tom das outras mensagens da oficina. */
export function textoDoOrcamento(ordem: OrdemCompleta, itens: ItemRascunho[], total: number, observacao?: string): string {
  const primeiroNome = ordem.veiculo.cliente.nome.split(' ')[0];
  const linhas = itens.map((i) => `- ${i.quantidade}x ${i.descricao}: ${formatarReais(i.subtotalCentavos)}`);
  return [
    `Olá, ${primeiroNome}! Segue o orçamento da OS #${ordem.numero} (${ordem.veiculo.modelo}, placa ${ordem.veiculo.placa}):`,
    ...linhas,
    `Total: ${formatarReais(total)}`,
    observacao ? `Obs.: ${observacao}` : null,
    'Responda APROVO para autorizar o serviço, ou mande sua dúvida por aqui.',
  ]
    .filter(Boolean)
    .join('\n');
}

@Injectable()
export class OrcamentosService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly estoque: EstoqueService,
    private readonly ordens: OrdensService,
    private readonly conversas: ConversasService,
  ) {}

  /**
   * Resolve os itens com os preços do banco e soma o total. O preço nunca vem de
   * quem pediu (nem da IA): só o id e a quantidade. Falta de estoque vira aviso.
   */
  async montar(oficinaId: string, pedido: ItemPedido[], ordemId?: string): Promise<Rascunho> {
    const agrupados = new Map<string, ItemPedido>();
    for (const item of pedido) {
      const chave = `${item.tipo}:${item.id}`;
      const atual = agrupados.get(chave);
      agrupados.set(chave, atual ? { ...atual, quantidade: atual.quantidade + item.quantidade } : item);
    }
    const lista = [...agrupados.values()];
    const ids = (tipo: ItemPedido['tipo']) => lista.filter((i) => i.tipo === tipo).map((i) => i.id);

    const [pecas, servicosAchados, ordem] = await Promise.all([
      this.estoque.porIds(oficinaId, ids('peca')),
      ids('servico').length
        ? this.db.query.servicos.findMany({ where: and(eq(servicos.oficinaId, oficinaId), inArray(servicos.id, ids('servico'))) })
        : Promise.resolve([]),
      ordemId ? this.ordens.porId(oficinaId, ordemId) : Promise.resolve(undefined),
    ]);
    if (ordemId && !ordem) throw new OrcamentoInvalidoError('Ordem de serviço não encontrada.');

    const avisos: string[] = [];
    const itens: ItemRascunho[] = lista.map((item) => {
      if (item.tipo === 'peca') {
        const peca = pecas.find((p) => p.id === item.id);
        if (!peca) throw new OrcamentoInvalidoError('Peça não encontrada no estoque desta oficina.');
        if (peca.quantidade < item.quantidade) {
          avisos.push(
            peca.quantidade === 0
              ? `${peca.descricao} (${peca.codigo}) está sem estoque: precisa encomendar.`
              : `${peca.descricao} (${peca.codigo}): só ${peca.quantidade} em estoque, o orçamento pede ${item.quantidade}.`,
          );
        }
        return {
          tipo: 'peca',
          id: peca.id,
          descricao: `${peca.descricao} ${peca.marca}`,
          quantidade: item.quantidade,
          precoUnitarioCentavos: peca.precoCentavos,
          subtotalCentavos: peca.precoCentavos * item.quantidade,
          emEstoque: peca.quantidade,
        };
      }
      const servico = servicosAchados.find((s) => s.id === item.id);
      if (!servico) throw new OrcamentoInvalidoError('Serviço não encontrado no catálogo desta oficina.');
      return {
        tipo: 'servico',
        id: servico.id,
        descricao: servico.nome,
        quantidade: item.quantidade,
        precoUnitarioCentavos: servico.precoCentavos,
        subtotalCentavos: servico.precoCentavos * item.quantidade,
      };
    });

    return {
      ordem: ordem
        ? { id: ordem.id, numero: ordem.numero, cliente: ordem.veiculo.cliente.nome, veiculo: ordem.veiculo.modelo, placa: ordem.veiculo.placa }
        : null,
      itens,
      totalCentavos: itens.reduce((soma, i) => soma + i.subtotalCentavos, 0),
      avisos,
    };
  }

  /**
   * Envia o orçamento: grava com os preços de agora, põe a OS em "aguardando aprovação"
   * com o novo valor e manda a mensagem no WhatsApp do cliente.
   */
  async enviar(oficina: Oficina, pedido: { ordemId: string; itens: ItemPedido[]; observacao?: string }) {
    if (pedido.itens.length === 0) throw new OrcamentoInvalidoError('O orçamento precisa de pelo menos um item.');
    const ordem = await this.ordens.porId(oficina.id, pedido.ordemId);
    if (!ordem) throw new OrcamentoInvalidoError('Ordem de serviço não encontrada.');
    if (ordem.status === 'entregue') throw new OrcamentoInvalidoError(`A OS #${ordem.numero} já foi entregue.`);

    const rascunho = await this.montar(oficina.id, pedido.itens, ordem.id);
    const itens: ItemOrcamento[] = rascunho.itens.map(({ tipo, id, descricao, quantidade, precoUnitarioCentavos }) => ({
      tipo, id, descricao, quantidade, precoUnitarioCentavos,
    }));
    const descricao = pedido.observacao?.trim() || rascunho.itens.map((i) => `${i.quantidade}x ${i.descricao}`).join(', ');

    const orcamento: Orcamento = await this.db.transaction(async (tx) => {
      const [novo] = await tx
        .insert(orcamentos)
        .values({ oficinaId: oficina.id, ordemId: ordem.id, itens, totalCentavos: rascunho.totalCentavos, observacao: pedido.observacao ?? null })
        .returning();
      await tx
        .update(ordensServico)
        .set({ status: 'aguardando_aprovacao', valorCentavos: rascunho.totalCentavos, descricao, atualizadoEm: sql`now()` })
        .where(and(eq(ordensServico.id, ordem.id), eq(ordensServico.oficinaId, oficina.id)));
      return novo!;
    });

    const cliente = ordem.veiculo.cliente;
    const conversa = await this.conversas.abrir(oficina.id, cliente.telefone, cliente.nome);
    const mensagem = await this.conversas.adicionar(
      conversa,
      'atendente',
      textoDoOrcamento(ordem, rascunho.itens, rascunho.totalCentavos, pedido.observacao),
    );
    return { orcamento, conversaId: conversa.id, mensagem, avisos: rascunho.avisos };
  }
}
