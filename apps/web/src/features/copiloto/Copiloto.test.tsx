import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../../api/cliente';
import type { Rascunho } from '../../api/tipos';
import { Copiloto } from './Copiloto';

const rascunho: Rascunho = {
  ordem: { id: 'os-1043', numero: 1043, cliente: 'Maria Souza', veiculo: 'Chevrolet Onix 1.0 Turbo', placa: 'QWE4R56' },
  itens: [
    { tipo: 'peca', id: 'p1', descricao: 'Pastilha de freio dianteira (jogo) Cobreq', quantidade: 1, precoUnitarioCentavos: 18900, subtotalCentavos: 18900, emEstoque: 4 },
    { tipo: 'servico', id: 's1', descricao: 'Troca de pastilhas de freio', quantidade: 1, precoUnitarioCentavos: 26000, subtotalCentavos: 26000 },
  ],
  totalCentavos: 44900,
  avisos: [],
};

function renderizar(aoEnviarOrcamento = vi.fn()) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={cliente}>
      <Copiloto aoEnviarOrcamento={aoEnviarOrcamento} />
    </QueryClientProvider>,
  );
  return aoEnviarOrcamento;
}

describe('Copiloto', () => {
  afterEach(() => vi.restoreAllMocks());

  it('pergunta, mostra o rascunho, ajusta a quantidade e envia ao cliente', async () => {
    const copiloto = vi.spyOn(api, 'copiloto').mockResolvedValue({ texto: 'Rascunho da OS #1043 pronto.', rascunho, ferramentasUsadas: ['montar_orcamento'] });
    const recalcular = vi.spyOn(api, 'recalcularOrcamento').mockResolvedValue({
      ...rascunho,
      itens: [{ ...rascunho.itens[0]!, quantidade: 2, subtotalCentavos: 37800 }, rascunho.itens[1]!],
      totalCentavos: 63800,
    });
    const enviar = vi.spyOn(api, 'enviarOrcamento').mockResolvedValue({
      orcamento: { id: 'o1', totalCentavos: 63800 },
      conversaId: 'c-maria',
      mensagem: { id: 'm1', conversaId: 'c-maria', autor: 'atendente', texto: 'orçamento', criadaEm: '2026-12-21T12:00:00Z' },
      avisos: [],
    });
    const usuario = userEvent.setup();
    const aoEnviar = renderizar();

    await usuario.click(screen.getByRole('button', { name: 'Perguntar à IA' }));
    const painel = screen.getByRole('dialog', { name: 'Assistente da oficina' });
    await usuario.type(within(painel).getByLabelText('Pergunta para o assistente'), 'orçamento da OS 1043: pastilha{Enter}');

    expect(copiloto).toHaveBeenCalledWith([{ papel: 'equipe', texto: 'orçamento da OS 1043: pastilha' }]);
    expect(await within(painel).findByText('Rascunho da OS #1043 pronto.')).toBeInTheDocument();
    const cartao = within(painel).getByRole('region', { name: 'Rascunho de orçamento' });
    expect(within(cartao).getByTestId('total-orcamento')).toHaveTextContent('449,00');

    await usuario.click(within(cartao).getByRole('button', { name: 'Aumentar Pastilha de freio dianteira (jogo) Cobreq' }));
    expect(recalcular).toHaveBeenCalledWith({ ordemId: 'os-1043', itens: [{ tipo: 'peca', id: 'p1', quantidade: 2 }, { tipo: 'servico', id: 's1', quantidade: 1 }] });
    expect(await within(cartao).findByText(/638,00/)).toBeInTheDocument();

    await usuario.click(within(cartao).getByRole('button', { name: 'Enviar ao cliente pelo WhatsApp' }));
    expect(enviar).toHaveBeenCalledWith({ ordemId: 'os-1043', itens: [{ tipo: 'peca', id: 'p1', quantidade: 2 }, { tipo: 'servico', id: 's1', quantidade: 1 }], observacao: undefined });
    expect(await within(painel).findByText(/enviado para Maria Souza no WhatsApp/)).toBeInTheDocument();
    expect(aoEnviar).toHaveBeenCalledWith('c-maria');
  });
});
