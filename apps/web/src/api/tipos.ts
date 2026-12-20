/** Formato das respostas da API (apps/api). */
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
