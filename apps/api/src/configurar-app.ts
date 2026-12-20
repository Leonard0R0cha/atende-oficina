import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import type { Env } from './config/env';

/** Configuração comum ao servidor e aos testes e2e. */
export function configurarApp(app: INestApplication, env: Pick<Env, 'CORS_ORIGIN'>): void {
  app.useLogger(app.get(Logger));
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableCors({ origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()) });
  app.enableShutdownHooks();
}
