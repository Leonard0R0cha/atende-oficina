/**
 * Regras de calendário da oficina.
 *
 * O Brasil não tem horário de verão desde 2019, então o fuso de São Paulo
 * é sempre UTC-3. Com isso os horários são montados sem biblioteca de datas.
 */
export const FUSO = 'America/Sao_Paulo';
const OFFSET = '-03:00';

/** Data local (YYYY-MM-DD) em São Paulo para um instante. */
export function dataLocal(instante: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instante);
}

export function instanteLocal(data: string, hora: number): Date {
  return new Date(`${data}T${String(hora).padStart(2, '0')}:00:00${OFFSET}`);
}

/** 0 = domingo ... 6 = sábado, para uma data local. */
export function diaDaSemana(data: string): number {
  return instanteLocal(data, 12).getUTCDay();
}

export function somarDias(data: string, dias: number): string {
  const d = instanteLocal(data, 12);
  d.setUTCDate(d.getUTCDate() + dias);
  return dataLocal(d);
}

/**
 * Horários de início de atendimento num dia, de hora em hora.
 * Domingo fechado; sábado só de manhã (até 12h).
 */
export function horariosDoDia(data: string, abreAs: number, fechaAs: number): Date[] {
  const dia = diaDaSemana(data);
  if (dia === 0) return [];
  const fim = dia === 6 ? Math.min(12, fechaAs) : fechaAs;
  const horarios: Date[] = [];
  for (let h = abreAs; h < fim; h++) {
    if (h === 12) continue; // almoço
    horarios.push(instanteLocal(data, h));
  }
  return horarios;
}

const FORMATO_HORARIO = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "seg 21/12 às 09:00" */
export function formatarHorario(instante: Date): string {
  const p = Object.fromEntries(
    FORMATO_HORARIO.formatToParts(instante).map((parte) => [parte.type, parte.value]),
  );
  const dia = (p.weekday ?? '').replace('.', '');
  return `${dia} ${p.day}/${p.month} às ${p.hour}:${p.minute}`;
}

export function formatarReais(centavos: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
    .format(centavos / 100)
    .replace(/\u00a0/g, ' ');
}
