import { Body, Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { ConversasService } from '../conversas/conversas.service';
import type { Oficina } from '../database/schema';
import { FILA, type FilaAtendimento } from '../fila/fila';
import { OficinaPorSlugPipe } from '../oficinas/oficina-por-slug.pipe';
import { telefoneWhatsapp } from './telefone';

const mensagemRecebida = z.object({
  telefone: telefoneWhatsapp,
  nome: z.string().trim().min(1).max(80).optional(),
  texto: z.string().trim().min(1, 'mensagem vazia').max(2000),
});

/**
 * Entrada de mensagens. Hoje recebe do simulador; o formato é o mínimo que
 * qualquer provedor de WhatsApp entrega (Meta Cloud API, Z-API, Twilio),
 * bastando um adaptador para o payload de cada um.
 */
@Controller('api/whatsapp/:slug')
export class WhatsappController {
  constructor(
    private readonly conversas: ConversasService,
    @Inject(FILA) private readonly fila: FilaAtendimento,
  ) {}

  @Post('mensagens')
  @HttpCode(202)
  async receber(
    @Param('slug', OficinaPorSlugPipe) oficina: Oficina,
    @Body({ schema: mensagemRecebida }) corpo: z.infer<typeof mensagemRecebida>,
  ) {
    const { conversa, mensagem } = await this.conversas.registrarEntrada({ oficinaId: oficina.id, ...corpo });
    await this.fila.enfileirar({ conversaId: conversa.id, mensagemId: mensagem.id });
    return { conversaId: conversa.id, mensagemId: mensagem.id };
  }
}
