import { sql, type SQL } from 'drizzle-orm';

const COM_ACENTO = 'áàâãäéèêëíìîïóòôõöúùûüç';
const SEM_ACENTO = 'aaaaaeeeeiiiiooooouuuuc';

/** Minúsculas e sem acento, para comparar texto digitado com o do banco. */
export const normalizar = (t: string) =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** A mesma normalização feita no Postgres. */
export const semAcento = (expressao: SQL) => sql`translate(lower(${expressao}), ${COM_ACENTO}, ${SEM_ACENTO})`;

// Palavras que aparecem em qualquer pergunta e só atrapalham a busca.
const IGNORAR = new Set([
  'tem', 'para', 'pro', 'pra', 'com', 'uma', 'umas', 'uns', 'dos', 'das', 'que', 'qual', 'quais', 'quanto',
  'quantos', 'quantas', 'estoque', 'peca', 'pecas', 'saber', 'quero', 'preciso', 'algum', 'alguma', 'ainda',
  'carro', 'veiculo', 'situacao', 'status', 'como', 'esta', 'ficou', 'placa', 'ordem', 'servico', 'ver',
  'mostra', 'mostrar', 'busca', 'buscar', 'procura', 'procurar', 'custa', 'preco', 'valor', 'aqui', 'ai',
]);

/** Quebra a busca em palavras úteis: sem acento, sem as genéricas, no máximo 8. */
export function palavrasDaBusca(termo: string): string[] {
  const palavras = normalizar(termo)
    .split(/[^a-z0-9]+/)
    .filter((p) => (p.length >= 3 || /^\d+$/.test(p)) && !IGNORAR.has(p));
  return [...new Set(palavras)].slice(0, 8);
}
