import type {
  Agendamento,
  Conversa,
  ItemPedido,
  Mensagem,
  MensagemCopiloto,
  Oficina,
  OrcamentoEnviado,
  Ordem,
  Rascunho,
  RespostaCopiloto,
} from './tipos';

export const SLUG = 'demo';
const BASE = `${import.meta.env.VITE_API_URL ?? ''}/api`;

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

async function chamar<T>(caminho: string, init?: RequestInit): Promise<T> {
  const resposta = await fetch(`${BASE}${caminho}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  if (!resposta.ok) {
    const corpo = (await resposta.json().catch(() => ({}))) as { message?: string | string[] };
    const mensagem = Array.isArray(corpo.message) ? corpo.message.join(', ') : corpo.message;
    throw new ErroApi(resposta.status, mensagem ?? `Erro ${resposta.status}`);
  }
  return resposta.json() as Promise<T>;
}

const oficina = `/oficinas/${SLUG}`;

export const api = {
  oficina: () => chamar<Oficina>(oficina),
  conversas: () => chamar<Conversa[]>(`${oficina}/conversas`),
  mensagens: (conversaId: string) => chamar<Mensagem[]>(`${oficina}/conversas/${conversaId}/mensagens`),
  ordens: () => chamar<Ordem[]>(`${oficina}/ordens`),
  agendamentos: () => chamar<Agendamento[]>(`${oficina}/agendamentos`),
  assumir: (conversaId: string) => chamar<Conversa>(`${oficina}/conversas/${conversaId}/assumir`, { method: 'POST' }),
  devolver: (conversaId: string) => chamar<Conversa>(`${oficina}/conversas/${conversaId}/devolver`, { method: 'POST' }),
  responderComoAtendente: (conversaId: string, texto: string) =>
    chamar<Mensagem>(`${oficina}/conversas/${conversaId}/mensagens`, { method: 'POST', body: JSON.stringify({ texto }) }),
  /** Simula a chegada de uma mensagem do WhatsApp do cliente. */
  enviarComoCliente: (telefone: string, texto: string, nome?: string) =>
    chamar<{ conversaId: string; mensagemId: string }>(`/whatsapp/${SLUG}/mensagens`, {
      method: 'POST',
      body: JSON.stringify({ telefone, texto, nome }),
    }),
  /** Assistente interno: a conversa fica no navegador e vai inteira a cada pergunta. */
  copiloto: (mensagens: MensagemCopiloto[]) =>
    chamar<RespostaCopiloto>(`${oficina}/copiloto`, { method: 'POST', body: JSON.stringify({ mensagens }) }),
  recalcularOrcamento: (pedido: { ordemId?: string; itens: ItemPedido[] }) =>
    chamar<Rascunho>(`${oficina}/orcamentos/rascunho`, { method: 'POST', body: JSON.stringify(pedido) }),
  enviarOrcamento: (pedido: { ordemId: string; itens: ItemPedido[]; observacao?: string }) =>
    chamar<OrcamentoEnviado>(`${oficina}/orcamentos`, { method: 'POST', body: JSON.stringify(pedido) }),
  urlEventos: () => `${BASE}${oficina}/eventos`,
};
