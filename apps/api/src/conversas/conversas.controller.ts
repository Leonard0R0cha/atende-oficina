import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Sse, type MessageEvent } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { z } from 'zod';
import type { Oficina } from '../database/schema';
import { OficinaPorSlugPipe } from '../oficinas/oficina-por-slug.pipe';
import { ConversasService } from './conversas.service';
import { EventosService } from './eventos.service';

const mensagemAtendente = z.object({ texto: z.string().trim().min(1).max(2000) });

/** Lado do atendente. Em produção ficaria atrás de autenticação. */
@Controller('api/oficinas/:slug')
export class ConversasController {
  constructor(
    private readonly conversas: ConversasService,
    private readonly eventos: EventosService,
  ) {}

  @Get('conversas')
  listar(@Param('slug', OficinaPorSlugPipe) oficina: Oficina) {
    return this.conversas.listar(oficina.id);
  }

  @Get('conversas/:id/mensagens')
  async mensagens(@Param('slug', OficinaPorSlugPipe) oficina: Oficina, @Param('id', ParseUUIDPipe) id: string) {
    const conversa = await this.conversas.porId(oficina.id, id);
    return this.conversas.historico(conversa.id, 200);
  }

  @Post('conversas/:id/assumir')
  async assumir(@Param('slug', OficinaPorSlugPipe) oficina: Oficina, @Param('id', ParseUUIDPipe) id: string) {
    const conversa = await this.conversas.porId(oficina.id, id);
    return this.conversas.definirModo(conversa, 'humano', 'Atendente assumiu pelo painel');
  }

  @Post('conversas/:id/devolver')
  async devolver(@Param('slug', OficinaPorSlugPipe) oficina: Oficina, @Param('id', ParseUUIDPipe) id: string) {
    const conversa = await this.conversas.porId(oficina.id, id);
    return this.conversas.definirModo(conversa, 'bot');
  }

  /** Atendente responde. Responder também tira o assistente da conversa. */
  @Post('conversas/:id/mensagens')
  async responder(
    @Param('slug', OficinaPorSlugPipe) oficina: Oficina,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: mensagemAtendente }) corpo: z.infer<typeof mensagemAtendente>,
  ) {
    let conversa = await this.conversas.porId(oficina.id, id);
    if (conversa.modo === 'bot') {
      conversa = await this.conversas.definirModo(conversa, 'humano', 'Atendente respondeu pelo painel');
    }
    return this.conversas.adicionar(conversa, 'atendente', corpo.texto);
  }

  /** Eventos em tempo real (Server-Sent Events) para o painel e o simulador. */
  @Sse('eventos')
  eventosDaOficina(@Param('slug', OficinaPorSlugPipe) oficina: Oficina): Observable<MessageEvent> {
    return this.eventos.daOficina(oficina.id);
  }
}
