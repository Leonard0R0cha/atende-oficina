import { join } from 'node:path';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** O banco ou uma transação aberta: os serviços aceitam os dois. */
export type Executor = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

export interface ConexaoDb {
  db: Db;
  driver: 'postgres' | 'pglite';
  fechar(): Promise<void>;
}

export const DB = Symbol('DB');
export const CONEXAO_DB = Symbol('CONEXAO_DB');

const PASTA_MIGRACOES = join(__dirname, '..', '..', 'drizzle');

/**
 * Abre o banco e aplica as migrações.
 * Com `databaseUrl` usa Postgres (node-postgres); sem ele usa PGlite,
 * o mesmo Postgres compilado para WebAssembly, que roda dentro do processo.
 * Os pacotes são importados sob demanda para não carregar o driver que não será usado.
 */
export async function abrirBanco(opcoes: {
  databaseUrl?: string;
  pgliteDir?: string;
}): Promise<ConexaoDb> {
  if (opcoes.databaseUrl) {
    const { Pool } = await import('pg');
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { migrate } = await import('drizzle-orm/node-postgres/migrator');
    const pool = new Pool({ connectionString: opcoes.databaseUrl, max: 10 });
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: PASTA_MIGRACOES });
    return { db: db as unknown as Db, driver: 'postgres', fechar: () => pool.end() };
  }

  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const cliente = new PGlite(opcoes.pgliteDir);
  const db = drizzle(cliente, { schema });
  await migrate(db, { migrationsFolder: PASTA_MIGRACOES });
  return { db: db as unknown as Db, driver: 'pglite', fechar: () => cliente.close() };
}
