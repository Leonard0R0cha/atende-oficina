import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { ASSISTENTE, type Assistente } from '../src/atendimento/assistente/assistente';
import { RELOGIO } from '../src/comum/relogio';
import { configurarApp } from '../src/configurar-app';
import { CONEXAO_DB } from '../src/database/database';
import { FILA, type FilaAtendimento } from '../src/fila/fila';
import { bancoDeTeste } from './banco-teste';

/** Segunda-feira de manhã: há horários livres no mesmo dia. */
export const AGORA = new Date('2026-12-21T09:30:00-03:00');

/** A API inteira sobre um PGlite em memória com os dados de demonstração. */
export async function montarApp(assistente?: Assistente) {
  const conexao = await bancoDeTeste(AGORA);
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONEXAO_DB)
    .useValue(conexao)
    .overrideProvider(RELOGIO)
    .useValue(() => AGORA);
  if (assistente) builder.overrideProvider(ASSISTENTE).useValue(assistente);

  const modulo = await builder.compile();
  const app = modulo.createNestApplication();
  configurarApp(app, { CORS_ORIGIN: '*' });
  await app.init();
  return { app, conexao, fila: app.get<FilaAtendimento>(FILA) };
}
