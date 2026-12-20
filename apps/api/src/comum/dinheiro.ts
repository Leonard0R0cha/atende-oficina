const FORMATO_REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 185000 -> "R$ 1.850,00" (com espaço comum, não o não separável do Intl). */
export function formatarReais(centavos: number): string {
  return FORMATO_REAIS.format(centavos / 100).replace(/\u00a0/g, ' ');
}
