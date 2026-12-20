/** Clientes fictícios da demo; os telefones batem com o seed da API. */
export interface Persona {
  nome: string;
  telefone: string;
  situacao: string;
}

export function telefoneNovo(): string {
  const salvo = localStorage.getItem('telefone-cliente-novo');
  if (salvo) return salvo;
  const t = `55119${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
  localStorage.setItem('telefone-cliente-novo', t);
  return t;
}

export const PERSONAS: Persona[] = [
  { nome: 'João Silva', telefone: '5535999990001', situacao: 'Gol com embreagem em andamento' },
  { nome: 'Maria Souza', telefone: '5535999990002', situacao: 'Orçamento esperando aprovação' },
  { nome: 'Carlos Pereira', telefone: '5535999990003', situacao: 'HB20 aguardando peça' },
  { nome: 'Cliente novo', telefone: '', situacao: 'Sem cadastro na oficina' },
];
