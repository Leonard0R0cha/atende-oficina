import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { carregarEnv } from './config/env';
import { configurarApp } from './configurar-app';

async function iniciar() {
  const env = carregarEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  configurarApp(app, env);

  // Em produção a API também entrega o front já compilado: um serviço só para publicar.
  const pastaWeb = env.WEB_DIST ?? join(__dirname, '..', '..', 'web', 'dist');
  if (existsSync(join(pastaWeb, 'index.html'))) {
    app.useStaticAssets(pastaWeb);
    app.use((req: Request, res: Response, next: NextFunction) =>
      req.method === 'GET' && !req.path.startsWith('/api') ? res.sendFile(join(pastaWeb, 'index.html')) : next(),
    );
  }

  await app.listen(env.PORT);
}

void iniciar();
