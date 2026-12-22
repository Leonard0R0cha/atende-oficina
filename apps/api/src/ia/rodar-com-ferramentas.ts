import type Anthropic from '@anthropic-ai/sdk';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { Ferramenta } from './ferramenta';

export interface PedidoIa {
  modelo: string;
  system: Anthropic.Beta.BetaTextBlockParam[];
  mensagens: Anthropic.Beta.BetaMessageParam[];
  ferramentas: Ferramenta[];
  esforco: 'low' | 'medium' | 'high';
  maxIteracoes: number;
}

export interface ResultadoIa {
  texto: string;
  ferramentasUsadas: string[];
  /** true quando o modelo se recusou a responder. */
  recusou: boolean;
  modelo: string;
  stop: string | null;
  tokens: { entrada: number; saida: number };
}

/**
 * Roda o loop de ferramentas do SDK (Tool Runner) até o modelo responder em texto.
 * Usado pelo assistente do WhatsApp e pelo assistente interno da oficina.
 */
export async function rodarComFerramentas(cliente: Anthropic, pedido: PedidoIa): Promise<ResultadoIa> {
  const runner = cliente.beta.messages.toolRunner({
    model: pedido.modelo,
    max_tokens: 16000,
    max_iterations: pedido.maxIteracoes,
    output_config: { effort: pedido.esforco },
    // Se o modelo recusar por política, a API tenta outro modelo na mesma chamada.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: pedido.system,
    tools: pedido.ferramentas.map((f) =>
      betaZodTool({ name: f.nome, description: f.descricao, inputSchema: f.esquema, run: (entrada) => f.executar(entrada) }),
    ),
    messages: pedido.mensagens,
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

  const base = {
    ferramentasUsadas: usadas,
    modelo: final.model,
    stop: final.stop_reason,
    tokens: { entrada: final.usage.input_tokens, saida: final.usage.output_tokens },
  };
  if (final.stop_reason === 'refusal') return { ...base, texto: '', recusou: true };

  const texto = final.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
  if (!texto) throw new Error(`Resposta sem texto (stop_reason: ${final.stop_reason})`);
  return { ...base, texto, recusou: false };
}
