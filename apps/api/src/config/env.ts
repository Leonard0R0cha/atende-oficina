import { z } from 'zod';

const vazioComoUndefined = (v: unknown) => (v === '' ? undefined : v);

const esquema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  // Sem DATABASE_URL a API usa PGlite (Postgres embutido): em memória,
  // ou gravado em disco quando PGLITE_DIR estiver definido.
  DATABASE_URL: z.preprocess(vazioComoUndefined, z.string().url().optional()),
  PGLITE_DIR: z.preprocess(vazioComoUndefined, z.string().optional()),

  // Sem REDIS_URL a fila roda em memória, no mesmo processo.
  REDIS_URL: z.preprocess(vazioComoUndefined, z.string().url().optional()),

  // "claude" usa a API da Anthropic; "simulado" responde por regras, sem custo.
  ASSISTENTE: z.enum(['claude', 'simulado']).optional(),
  ANTHROPIC_API_KEY: z.preprocess(vazioComoUndefined, z.string().optional()),
  CLAUDE_MODEL: z.string().default('claude-opus-5-5'),

  // Pasta do front compilado (apps/web/dist). Se existir, a API também serve o site.
  WEB_DIST: z.preprocess(vazioComoUndefined, z.string().optional()),

  SEED_DEMO: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof esquema> & { ASSISTENTE: 'claude' | 'simulado' };

export function carregarEnv(fonte: NodeJS.ProcessEnv = process.env): Env {
  const resultado = esquema.safeParse(fonte);
  if (!resultado.success) {
    const problemas = resultado.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Variáveis de ambiente inválidas:\n${problemas}`);
  }
  const env = resultado.data;
  return {
    ...env,
    ASSISTENTE: env.ASSISTENTE ?? (env.ANTHROPIC_API_KEY ? 'claude' : 'simulado'),
  };
}

export const ENV = Symbol('ENV');
