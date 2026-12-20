import { formatarReais, formatarTelefone } from './formato';

it('formata telefone brasileiro e mantém estrangeiro com +', () => {
  expect(formatarTelefone('5535999990001')).toBe('(35) 99999-0001');
  expect(formatarTelefone('14155550100')).toBe('+14155550100');
});

it('formata centavos em reais', () => {
  expect(formatarReais(18900).replace(/\s/g, ' ')).toBe('R$ 189,00');
});
