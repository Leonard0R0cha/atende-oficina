import Anthropic from '@anthropic-ai/sdk';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import { Logger } from '@nestjs/common';
import type { Mensagem, Oficina } from '../../database/schema';
import { dataLocal, formatarHorario, FUSO } from '../../comum/tempo';
import type { Assistente, ContextoAtendimento, RespostaAssistente } from './assistente';

const MAX_ITERACOES = 6;

/** Instruções fixas: ficam iguais entre requisições para aproveitar o cache de prompt. */
export function instrucoes(oficina: Oficina): string {
  return `Você é o assistente de WhatsApp da ${oficina.nome}, uma oficina mecânica.
Endereço: ${oficina.endereco}. Telefone fixo: ${oficina.telefone}.
Atendimento: segunda a sexta das ${oficina.abreAs}h às ${oficina.fechaAs}h (fecha para almoço das 12h às 13h), sábado das ${oficina.abreAs}h às 12h, domingo fechado.

Como responder:
- Português do Brasil, tom cordial e direto, como numa conversa de WhatsApp. Mensagens curtas, sem markdown (nada de **, #, tabelas). Pode usar listas simples com "-".
- Status de carro, orçamento ou previsão: use consultar_ordens_de_servico. Só fale das ordens que a ferramenta devolver.
- Preços: use listar_servicos. Nunca invente preço, prazo ou diagnóstico. Para problema que não está no catálogo, ofereça o diagnóstico eletrônico ou uma avaliação presencial.
- Agendamento: descubra o serviço, mostre de 3 a 5 horários de horarios_disponiveis e só chame agendar_servico depois que o cliente escolher. Se for cliente novo, pergunte o nome antes.
- Aprovação de orçamento, reclamação, garantia, desconto, ou se o cliente pedir uma pessoa: use transferir_para_atendente e avise que alguém vai responder.
- Os ids e os valores "inicio" das ferramentas são internos: não mostre ao cliente.`;
}

/**
 * Converte o histórico do banco no formato da API: cliente vira "user";
 * assistente e atendente viram "assistant". A conversa precisa começar pelo cliente.
 */
export function paraMensagensApi(historico: Mensagem[]): Anthropic.Beta.BetaMessageParam[] {
  const resultado: Anthropic.Beta.BetaMessageParam[] = [];
  for (const m of historico) {
    if (m.autor === 'sistema') continue;
    const role = m.autor === 'cliente' ? 'user' : 'assistant';
    if (resultado.length === 0 && role === 'assistant') continue;
    const texto = m.autor === 'atendente' ? `[atendente humano] ${m.texto}` : m.texto;
    resultado.push({ role, content: texto });
  }
  return resultado;
}

export class ClaudeAssistente implements Assistente {
  readonly nome = 'claude' as const;
  private readonly logger = new Logger('ClaudeAssistente');

  constructor(
    private readonly cliente: Anthropic,
    private readonly modelo: string,
  ) {}

  async responder(ctx: ContextoAtendimento): Promise<RespostaAssistente> {
    const ferramentas = ctx.ferramentas.map((f) =>
      betaZodTool({
        name: f.nome,
        description: f.descricao,
        inputSchema: f.esquema,
        run: (entrada) => f.executar(entrada),
      }),
    );

    const runner = this.cliente.beta.messages.toolRunner({
      model: this.modelo,
      max_tokens: 16000,
      max_iterations: MAX_ITERACOES,
      // Atendimento de chat: pouca deliberação, resposta rápida.
      output_config: { effort: 'low' },
      // Se o modelo recusar por política, a API tenta outro modelo na mesma chamada.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [
        { type: 'text', text: instrucoes(ctx.oficina), cache_control: { type: 'ephemeral' } },
        {
          type: 'text',
          text: `Agora: ${formatarHorario(ctx.agora)} (${dataLocal(ctx.agora)}, fuso ${FUSO}). Contato: ${ctx.conversa.nomeContato ?? 'sem nome'}.`,
        },
      ],
      tools: ferramentas,
      messages: paraMensagensApi(ctx.historico),
    });

    const usadas: string[] = [];
    let final: Anthropic.Beta.BetaMessage | undefined;
    for await (const mensagem of runner) {
      final = mensagem;
      for (const bloco of mensagem.content) {
        if (bloco.type === 'tool_use') usadas.push(bloco.name);
      }
    }
    if (!final) throw new Error('O modelo não devolveu resposta');

    this.logger.log(
      {
        conversaId: ctx.conversa.id,
        modelo: final.model,
        stop: final.stop_reason,
        ferramentas: usadas,
        tokens: { entrada: final.usage.input_tokens, saida: final.usage.output_tokens },
      },
      'Resposta gerada',
    );

    if (final.stop_reason === 'refusal') {
      return { texto: '', ferramentasUsadas: usadas, recusou: true };
    }

    const texto = final.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('\n')
      .trim();
    if (!texto) throw new Error(`Resposta sem texto (stop_reason: ${final.stop_reason})`);

    return { texto, ferramentasUsadas: usadas };
  }
}
