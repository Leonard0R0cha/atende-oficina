import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ENV, type Env } from '../config/env';
import { abrirBanco, CONEXAO_DB, DB, type ConexaoDb } from './database';
import { semearDemo } from './seed';

@Global()
@Module({
  providers: [
    {
      provide: CONEXAO_DB,
      inject: [ENV],
      useFactory: async (env: Env): Promise<ConexaoDb> => {
        const conexao = await abrirBanco({ databaseUrl: env.DATABASE_URL, pgliteDir: env.PGLITE_DIR });
        if (env.SEED_DEMO) await semearDemo(conexao.db);
        return conexao;
      },
    },
    { provide: DB, inject: [CONEXAO_DB], useFactory: (c: ConexaoDb) => c.db },
  ],
  exports: [CONEXAO_DB, DB],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(CONEXAO_DB) private readonly conexao: ConexaoDb) {}

  onApplicationShutdown(): Promise<void> {
    return this.conexao.fechar();
  }
}
