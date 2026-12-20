import { horariosDoDia } from '../agenda/grade';
import { formatarReais } from './dinheiro';
import { dataLocal, formatarHorario, instanteLocal } from './tempo';

describe('tempo e dinheiro', () => {
  it('converte para a data local de São Paulo, não a de UTC', () => {
    // 01:30 UTC do dia 22 ainda é 22:30 do dia 21 em São Paulo.
    expect(dataLocal(new Date('2026-12-22T01:30:00Z'))).toBe('2026-12-21');
  });

  it('formata horário e dinheiro como o cliente lê no WhatsApp', () => {
    expect(formatarHorario(instanteLocal('2026-12-21', 9))).toBe('seg 21/12 às 09:00');
    expect(formatarReais(185000)).toBe('R$ 1.850,00');
  });
});

describe('horariosDoDia', () => {
  it('monta a grade do dia sem o horário de almoço', () => {
    const horas = horariosDoDia('2026-12-21', 8, 18).map((d) => formatarHorario(d).slice(-5));
    expect(horas).toEqual(['08:00', '09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00', '17:00']);
  });

  it('não abre no domingo e fecha meio-dia no sábado', () => {
    expect(horariosDoDia('2026-12-27', 8, 18)).toEqual([]);
    expect(horariosDoDia('2026-12-26', 8, 18)).toHaveLength(4);
  });
});
