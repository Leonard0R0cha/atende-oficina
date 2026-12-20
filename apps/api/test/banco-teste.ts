import { abrirBanco, type ConexaoDb } from '../src/db/database';
import { semearDemo } from '../src/db/seed';

/** Banco PGlite em memória, migrado e com os dados de demonstração. */
export async function bancoDeTeste(agora = new Date()): Promise<ConexaoDb> {
  const conexao = await abrirBanco({});
  await semearDemo(conexao.db, agora);
  return conexao;
}
