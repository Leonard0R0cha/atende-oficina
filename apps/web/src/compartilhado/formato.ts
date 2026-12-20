const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const diaHora = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});
const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const formatarHora = (iso: string) => hora.format(new Date(iso));
export const formatarDiaHora = (iso: string) => diaHora.format(new Date(iso)).replace('.', '');
export const formatarReais = (centavos: number) => reais.format(centavos / 100);

/** 5535999990001 -> (35) 99999-0001 */
export function formatarTelefone(t: string): string {
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(t);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : `+${t}`;
}

/** Nome salvo do contato ou, sem ele, o telefone formatado. */
export const nomeDoContato = (c: { nomeContato: string | null; telefone: string }) =>
  c.nomeContato ?? formatarTelefone(c.telefone);

/** "João Silva" -> "JS"; "Carlos" -> "CA". */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  if (partes.length === 1) return partes[0]!.slice(0, 2).toUpperCase();
  return (partes[0]![0]! + partes.at(-1)![0]!).toUpperCase();
}

const semana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'America/Sao_Paulo' });
const diaMes = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });

/** Partes para o bloco de data da agenda: { semana: 'Seg', dia: '21/12', hora: '09:00' }. */
export function partesDaData(iso: string) {
  const d = new Date(iso);
  const s = semana.format(d).replace('.', '');
  return { semana: s.charAt(0).toUpperCase() + s.slice(1), dia: diaMes.format(d), hora: hora.format(d) };
}
