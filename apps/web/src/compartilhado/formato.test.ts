import { formatarReais, formatarTelefone, iniciais, partesDaData } from './formato';

it('formata telefone brasileiro e mantém estrangeiro com +', () => {
  expect(formatarTelefone('5535999990001')).toBe('(35) 99999-0001');
  expect(formatarTelefone('14155550100')).toBe('+14155550100');
});

it('formata centavos em reais', () => {
  expect(formatarReais(18900).replace(/\s/g, ' ')).toBe('R$ 189,00');
});

it('tira as iniciais do nome', () => {
  expect(iniciais('João Silva')).toBe('JS');
  expect(iniciais('Maria da Souza')).toBe('MS');
  expect(iniciais('Carlos')).toBe('CA');
});

it('quebra a data em partes para a agenda, no horário de São Paulo', () => {
  // 12:00 UTC de segunda, 21/12/2026 = 09:00 em São Paulo
  expect(partesDaData('2026-12-21T12:00:00Z')).toEqual({ semana: 'Seg', dia: '21/12', hora: '09:00' });
});
