export const SLUG = 'demo';
const BASE = `${import.meta.env.VITE_API_URL ?? ''}/api`;

export type Autor = 'cliente' | 'assistente' | 'atendente' | 'sistema';
export type Modo = 'bot' | 'humano';
export type StatusOrdem = 'aguardando_aprovacao' | 'em_andamento' | 'aguardando_peca' | 'pronto' | 'entregue';

export interface Mensagem {
  id: string;
  conversaId: string;
  autor: Autor;
  texto: string;
  criadaEm: string;
}

export interface Conversa {
  id: string;
  telefone: string;
  nomeContato: string | null;
  modo: Modo;
  motivoTransferencia: string | null;
  atualizadaEm: string;
  ultimaMensagem: { texto: string; autor: Autor; criadaEm: string } | null;
}

export interface Oficina {
  id: string;
  nome: string;
  endereco: string;
  telefone: string;
  assistente: 'claude' | 'simulado';
}

export interface Ordem {
  id: string;
  numero: number;
  status: StatusOrdem;
  descricao: string;
  valorCentavos: number;
  previsao: string | null;
  veiculo: { placa: string; modelo: string; cliente: { nome: string } };
}

export interface Agendamento {
  id: string;
  inicio: string;
  cliente: string;
  telefone: string;
  servico: string;
}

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
  urlEventos: () => `${BASE}${oficina}/eventos`,
};

export const chaves = {
  oficina: ['oficina'] as const,
  conversas: ['conversas'] as const,
  mensagens: (conversaId: string) => ['mensagens', conversaId] as const,
  ordens: ['ordens'] as const,
  agendamentos: ['agendamentos'] as const,
};
