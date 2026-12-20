import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import type { Conversa, Mensagem, Oficina } from '../../database/schema';
import type { ContextoAtendimento } from './assistente';
import { ClaudeAssistente, paraMensagensApi } from './claude.assistente';

const msg = (autor: Mensagem['autor'], texto: string): Mensagem => ({
  id: crypto.randomUUID(),
  conversaId: 'c1',
  autor,
  texto,
  criadaEm: new Date(),
});

const oficina = { id: 'o1', nome: 'Oficina Teste', endereco: 'Rua A', telefone: '1', abreAs: 8, fechaAs: 18 } as Oficina;
const conversa = { id: 'c1', oficinaId: 'o1', telefone: '5535999990001', nomeContato: 'João' } as Conversa;

/** Cliente da Anthropic de mentira: o toolRunner devolve as mensagens dadas. */
function clienteFalso(mensagens: Partial<Anthropic.Beta.BetaMessage>[]) {
  const toolRunner = jest.fn(() => ({
    async *[Symbol.asyncIterator]() {
      for (const m of mensagens) {
        yield { model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: 5 }, ...m };
      }
    },
  }));
  return { cliente: { beta: { messages: { toolRunner } } } as unknown as Anthropic, toolRunner };
}

function contexto(historico: Mensagem[]): ContextoAtendimento {
  return {
    oficina,
    conversa,
    historico,
    agora: new Date('2026-12-21T12:30:00Z'),
    ferramentas: [
      { nome: 'listar_servicos', descricao: 'Catálogo', esquema: z.object({}), executar: async () => 'Troca de óleo' },
    ],
  };
}

describe('paraMensagensApi', () => {
  it('mapeia autores para papéis, ignora sistema e começa pelo cliente', () => {
    const api = paraMensagensApi([
      msg('assistente', 'mensagem antiga solta'),
      msg('cliente', 'oi'),
      msg('sistema', 'interno'),
      msg('atendente', 'Pedro aqui'),
      msg('cliente', 'valeu'),
    ]);
    expect(api).toEqual([
      { role: 'user', content: 'oi' },
      { role: 'assistant', content: '[atendente humano] Pedro aqui' },
      { role: 'user', content: 'valeu' },
    ]);
  });
});

describe('ClaudeAssistente', () => {
  it('chama o tool runner com modelo, ferramentas, effort e fallback, e devolve o texto final', async () => {
    const { cliente, toolRunner } = clienteFalso([
      { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'listar_servicos', input: {} } as Anthropic.Beta.BetaToolUseBlock] },
      { stop_reason: 'end_turn', content: [{ type: 'text', text: 'A troca de óleo sai R$ 189.' } as Anthropic.Beta.BetaTextBlock] },
    ]);

    const resposta = await new ClaudeAssistente(cliente, 'claude-opus-5-5').responder(contexto([msg('cliente', 'quanto é a troca de óleo?')]));

    expect(resposta).toEqual({ texto: 'A troca de óleo sai R$ 189.', ferramentasUsadas: ['listar_servicos'] });
    const params = (toolRunner.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(params).toMatchObject({
      model: 'claude-opus-5-5',
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages: [{ role: 'user', content: 'quanto é a troca de óleo?' }],
    });
    expect((params.tools as { name: string }[]).map((t) => t.name)).toEqual(['listar_servicos']);
  });

  it('sinaliza recusa em vez de mandar texto vazio ao cliente', async () => {
    const { cliente } = clienteFalso([{ stop_reason: 'refusal', content: [] }]);
    const resposta = await new ClaudeAssistente(cliente, 'claude-opus-5-5').responder(contexto([msg('cliente', 'oi')]));
    expect(resposta.recusou).toBe(true);
  });
});
