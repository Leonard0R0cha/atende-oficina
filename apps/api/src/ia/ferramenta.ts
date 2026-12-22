import type { z } from 'zod';

/**
 * Ferramenta que um assistente pode usar. Fica independente do SDK da
 * Anthropic para que os assistentes simulados e os testes usem as mesmas regras.
 */
export interface Ferramenta<E extends z.ZodType = z.ZodType> {
  nome: string;
  descricao: string;
  esquema: E;
  executar(entrada: z.infer<E>): Promise<string>;
}

/** Apaga o tipo do esquema para guardar ferramentas diferentes na mesma lista. */
export function ferramenta<E extends z.ZodType>(f: Ferramenta<E>): Ferramenta {
  return f as unknown as Ferramenta;
}

/** Acha uma ferramenta pelo nome (usado pelos assistentes simulados). */
export function usarFerramenta(ferramentas: Ferramenta[], nome: string): Ferramenta {
  const f = ferramentas.find((x) => x.nome === nome);
  if (!f) throw new Error(`Ferramenta ${nome} não disponível`);
  return f;
}
