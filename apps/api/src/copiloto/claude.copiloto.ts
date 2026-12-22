import type Anthropic from '@anthropic-ai/sdk';
import { Logger } from '@nestjs/common';
import { formatarHorario } from '../comum/tempo';
import type { Oficina } from '../database/schema';
import { rodarComFerramentas } from '../ia/rodar-com-ferramentas';
import type { ContextoCopiloto, Copiloto, MensagemCopiloto, RespostaCopiloto } from './copiloto';

export function instrucoesCopiloto(oficina: Oficina): string {
  return `Você é o assistente interno da ${oficina.nome}, uma oficina mecânica. Quem fala com você é a equipe (mecânicos e atendentes), não o cliente.

O que você faz:
- Procura peças no estoque (buscar_pecas): diga quantas tem, o preço e a prateleira. Peça com quantidade 0 está sem estoque.
- Consulta ordens de serviço (consultar_ordens) por número, placa, carro ou cliente.
- Monta rascunho de orçamento (montar_orcamento) a partir do relato do mecânico.

Para montar um orçamento:
1. Descubra a OS. Se o mecânico não disse o número nem a placa, pergunte.
2. Veja o modelo do carro na OS e procure cada peça citada já com o modelo no termo ("pastilha onix").
3. Use só peças cuja aplicação sirva para aquele carro. Some a mão de obra do catálogo (listar_servicos) quando existir serviço correspondente.
4. Chame montar_orcamento uma vez, com todos os itens. Não invente peça, quantidade ou preço: se algo não estiver no estoque, diga que precisa encomendar.
5. Responda com um resumo curto e avise o que falta no estoque. Diga que o rascunho está no painel para revisar e enviar: você não envia nada ao cliente.

Estilo: português do Brasil, direto, mensagens curtas. Sem markdown pesado (nada de tabelas ou **). Pode usar listas com "-". Não mostre ids internos.`;
}

/** Equipe vira "user", assistente vira "assistant"; a conversa começa pela equipe. */
export function paraMensagensCopiloto(mensagens: MensagemCopiloto[]): Anthropic.Beta.BetaMessageParam[] {
  const resultado: Anthropic.Beta.BetaMessageParam[] = [];
  for (const m of mensagens) {
    const role = m.papel === 'equipe' ? 'user' : 'assistant';
    if (resultado.length === 0 && role === 'assistant') continue;
    resultado.push({ role, content: m.texto });
  }
  return resultado;
}

export class ClaudeCopiloto implements Copiloto {
  readonly nome = 'claude' as const;
  private readonly logger = new Logger('ClaudeCopiloto');

  constructor(
    private readonly cliente: Anthropic,
    private readonly modelo: string,
  ) {}

  async responder(ctx: ContextoCopiloto): Promise<RespostaCopiloto> {
    const r = await rodarComFerramentas(this.cliente, {
      modelo: this.modelo,
      maxIteracoes: 10,
      // Montar orçamento pede mais cuidado que responder cliente no WhatsApp.
      esforco: 'medium',
      system: [
        { type: 'text', text: instrucoesCopiloto(ctx.oficina), cache_control: { type: 'ephemeral' } },
        { type: 'text', text: `Agora: ${formatarHorario(ctx.agora)}.` },
      ],
      ferramentas: ctx.ferramentas,
      mensagens: paraMensagensCopiloto(ctx.mensagens),
    });
    this.logger.log({ modelo: r.modelo, stop: r.stop, ferramentas: r.ferramentasUsadas, tokens: r.tokens }, 'Resposta do assistente interno');
    return { texto: r.texto, ferramentasUsadas: r.ferramentasUsadas, recusou: r.recusou };
  }
}
