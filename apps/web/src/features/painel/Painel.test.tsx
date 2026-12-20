import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Conversa, Mensagem } from '../../api/tipos';
import { api } from '../../api/cliente';
import { Painel } from './Painel';

const conversa: Conversa = {
  id: 'c1',
  telefone: '5535999990001',
  nomeContato: 'João Silva',
  modo: 'bot',
  motivoTransferencia: null,
  atualizadaEm: '2026-12-21T12:00:00Z',
  ultimaMensagem: { texto: 'meu carro tá pronto?', autor: 'cliente', criadaEm: '2026-12-21T12:00:00Z' },
};
const mensagens: Mensagem[] = [
  { id: 'm1', conversaId: 'c1', autor: 'cliente', texto: 'meu carro tá pronto?', criadaEm: '2026-12-21T12:00:00Z' },
  { id: 'm2', conversaId: 'c1', autor: 'assistente', texto: 'Está em andamento.', criadaEm: '2026-12-21T12:00:05Z' },
];

function renderizar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <Painel aoSelecionar={() => {}} digitando={new Set(['5535999990001'])} />
    </QueryClientProvider>,
  );
}

describe('Painel', () => {
  beforeEach(() => {
    vi.spyOn(api, 'conversas').mockResolvedValue([conversa]);
    vi.spyOn(api, 'mensagens').mockResolvedValue(mensagens);
  });
  afterEach(() => vi.restoreAllMocks());

  it('lista as conversas e mostra o histórico da selecionada', async () => {
    renderizar();
    const lista = await screen.findByRole('list', { name: 'Lista de conversas' });
    expect(await within(lista).findByText('João Silva')).toBeInTheDocument();
    expect(within(lista).getByText('assistente digitando…')).toBeInTheDocument();
    expect(await screen.findByText('Está em andamento.')).toBeInTheDocument();
  });

  it('assume a conversa e responde como atendente', async () => {
    const assumir = vi.spyOn(api, 'assumir').mockResolvedValue({ ...conversa, modo: 'humano' });
    const responder = vi.spyOn(api, 'responderComoAtendente').mockResolvedValue({
      id: 'm3', conversaId: 'c1', autor: 'atendente', texto: 'Oi, é o Pedro', criadaEm: '2026-12-21T12:01:00Z',
    });
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(await screen.findByRole('button', { name: 'Assumir conversa' }));
    expect(assumir).toHaveBeenCalledWith('c1');

    await usuario.type(screen.getByLabelText('Resposta do atendente'), 'Oi, é o Pedro{Enter}');
    expect(responder).toHaveBeenCalledWith('c1', 'Oi, é o Pedro');
    expect(await screen.findByText('Oi, é o Pedro')).toBeInTheDocument();
  });
});
