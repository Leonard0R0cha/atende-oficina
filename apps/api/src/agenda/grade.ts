import { diaDaSemana, instanteLocal } from '../comum/tempo';

/**
 * Horários de início de atendimento num dia, de hora em hora.
 * Domingo fechado; sábado só de manhã (até 12h); almoço das 12h às 13h.
 */
export function horariosDoDia(data: string, abreAs: number, fechaAs: number): Date[] {
  const dia = diaDaSemana(data);
  if (dia === 0) return [];
  const fim = dia === 6 ? Math.min(12, fechaAs) : fechaAs;
  const horarios: Date[] = [];
  for (let h = abreAs; h < fim; h++) {
    if (h === 12) continue;
    horarios.push(instanteLocal(data, h));
  }
  return horarios;
}
