import { Body, Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { ConversasService } from '../conversas/conversas.service';
import { FILA, type FilaAtendimento } from '../fila/fila';
import { OficinaService } from '../oficina/oficina.service';

/**
 * Telefone no formato que o WhatsApp usa (E.164 sem o "+"): só dígitos e
 * com DDI. Com "+" o DDI já veio; sem ele, número com DDD + 8 ou 9 dígitos
 * é tratado como brasileiro e ganha o 55.
 */
export const telefoneWhatsapp = z
  .string()
  .transform((t) => {
    const digitos = t.replace(/\D/g, '');
    const semDdi = !t.trim().startsWith('+') && (digitos.length === 10 || digitos.length === 11);
    return semDdi ? `55${digitos}` : digitos;
  })
  .pipe(z.string().min(11, 'telefone inválido').max(15, 'telefone inválido'));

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
    private readonly oficinas: OficinaService,
    private readonly conversas: ConversasService,
    @Inject(FILA) private readonly fila: FilaAtendimento,
  ) {}

  @Post('mensagens')
  @HttpCode(202)
  async receber(
    @Param('slug') slug: string,
    @Body({ schema: mensagemRecebida }) corpo: z.infer<typeof mensagemRecebida>,
  ) {
    const oficina = await this.oficinas.porSlug(slug);
    const { conversa, mensagem } = await this.conversas.registrarEntrada({
      oficinaId: oficina.id,
      ...corpo,
    });
    await this.fila.enfileirar({ conversaId: conversa.id, mensagemId: mensagem.id });
    return { conversaId: conversa.id, mensagemId: mensagem.id };
  }
}
