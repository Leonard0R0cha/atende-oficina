import type Anthropic from '@anthropic-ai/sdk';
import type { Oficina } from '../database/schema';
import { ClaudeCopiloto, paraMensagensCopiloto } from './claude.copiloto';

const oficina = { id: 'o1', nome: 'Oficina Teste', endereco: 'Rua A', telefone: '1', abreAs: 8, fechaAs: 18 } as Oficina;

function clienteFalso(mensagens: Partial<Anthropic.Beta.BetaMessage>[]) {
  const toolRunner = jest.fn(() => ({
    async *[Symbol.asyncIterator]() {
      for (const m of mensagens) yield { model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: 5 }, ...m };
    },
  }));
  return { cliente: { beta: { messages: { toolRunner } } } as unknown as Anthropic, toolRunner };
}

describe('paraMensagensCopiloto', () => {
  it('equipe vira user, assistente vira assistant, começando pela equipe', () => {
    expect(
      paraMensagensCopiloto([
        { papel: 'assistente', texto: 'boas-vindas' },
        { papel: 'equipe', texto: 'tem pastilha?' },
        { papel: 'assistente', texto: 'tem 4' },
        { papel: 'equipe', texto: 'e disco?' },
      ]),
    ).toEqual([
      { role: 'user', content: 'tem pastilha?' },
      { role: 'assistant', content: 'tem 4' },
      { role: 'user', content: 'e disco?' },
    ]);
  });
});

describe('ClaudeCopiloto', () => {
  it('usa esforço médio e devolve o texto e as ferramentas usadas', async () => {
    const { cliente, toolRunner } = clienteFalso([
      { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'buscar_pecas', input: { termo: 'pastilha onix' } } as Anthropic.Beta.BetaToolUseBlock] },
      { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Tem 4 na prateleira B2.' } as Anthropic.Beta.BetaTextBlock] },
    ]);
    const r = await new ClaudeCopiloto(cliente, 'claude-opus-5-5').responder({
      oficina,
      mensagens: [{ papel: 'equipe', texto: 'tem pastilha do onix?' }],
      ferramentas: [],
      agora: new Date('2026-12-21T12:00:00Z'),
    });
    expect(r).toEqual({ texto: 'Tem 4 na prateleira B2.', ferramentasUsadas: ['buscar_pecas'], recusou: false });
    expect((toolRunner.mock.calls[0] as unknown[])[0]).toMatchObject({ output_config: { effort: 'medium' }, fallbacks: 'default' });
  });
});
