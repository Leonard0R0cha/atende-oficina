import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import type { Oficina } from '../database/schema';
import { OficinaPorSlugPipe } from '../oficinas/oficina-por-slug.pipe';
import { CopilotoService } from './copiloto.service';

const pergunta = z.object({
  mensagens: z
    .array(z.object({ papel: z.enum(['equipe', 'assistente']), texto: z.string().trim().min(1).max(2000) }))
    .min(1)
    .max(20)
    .refine((m) => m.at(-1)?.papel === 'equipe', 'a última mensagem precisa ser da equipe'),
});

/** Assistente interno da equipe. Em produção ficaria atrás de autenticação, como o painel. */
@Controller('api/oficinas/:slug/copiloto')
export class CopilotoController {
  constructor(private readonly copiloto: CopilotoService) {}

  @Post()
  @HttpCode(200)
  perguntar(@Param('slug', OficinaPorSlugPipe) oficina: Oficina, @Body({ schema: pergunta }) corpo: z.infer<typeof pergunta>) {
    return this.copiloto.responder(oficina, corpo.mensagens);
  }
}
