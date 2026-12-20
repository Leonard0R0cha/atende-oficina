import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Sse,
  type MessageEvent,
} from '@nestjs/common';
import { from, mergeMap, type Observable } from 'rxjs';
import { z } from 'zod';
import { ASSISTENTE, type Assistente } from '../assistente/assistente';
import { ConversasService } from '../conversas/conversas.service';
import { EventosService } from '../conversas/eventos.service';
import { OficinaService } from '../oficina/oficina.service';

const mensagemAtendente = z.object({ texto: z.string().trim().min(1).max(2000) });

/** API do painel da oficina. Em produção ficaria atrás de autenticação. */
@Controller('api/oficinas/:slug')
export class PainelController {
  constructor(
    private readonly oficinas: OficinaService,
    private readonly conversas: ConversasService,
    private readonly eventos: EventosService,
    @Inject(ASSISTENTE) private readonly assistente: Assistente,
  ) {}

  @Get()
  async oficina(@Param('slug') slug: string) {
    const oficina = await this.oficinas.porSlug(slug);
    return { ...oficina, assistente: this.assistente.nome };
  }

  @Get('conversas')
  async listarConversas(@Param('slug') slug: string) {
    const oficina = await this.oficinas.porSlug(slug);
    return this.conversas.listar(oficina.id);
  }

  @Get('conversas/:id/mensagens')
  async mensagens(@Param('slug') slug: string, @Param('id', ParseUUIDPipe) id: string) {
    const oficina = await this.oficinas.porSlug(slug);
    const conversa = await this.conversas.porId(oficina.id, id);
    return this.conversas.historico(conversa.id, 200);
  }

  @Post('conversas/:id/assumir')
  async assumir(@Param('slug') slug: string, @Param('id', ParseUUIDPipe) id: string) {
    const oficina = await this.oficinas.porSlug(slug);
    const conversa = await this.conversas.porId(oficina.id, id);
    return this.conversas.definirModo(conversa, 'humano', 'Atendente assumiu pelo painel');
  }

  @Post('conversas/:id/devolver')
  async devolver(@Param('slug') slug: string, @Param('id', ParseUUIDPipe) id: string) {
    const oficina = await this.oficinas.porSlug(slug);
    const conversa = await this.conversas.porId(oficina.id, id);
    return this.conversas.definirModo(conversa, 'bot');
  }

  /** Atendente responde. Responder também tira o assistente da conversa. */
  @Post('conversas/:id/mensagens')
  async responder(
    @Param('slug') slug: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: mensagemAtendente }) corpo: z.infer<typeof mensagemAtendente>,
  ) {
    const oficina = await this.oficinas.porSlug(slug);
    let conversa = await this.conversas.porId(oficina.id, id);
    if (conversa.modo === 'bot') {
      conversa = await this.conversas.definirModo(conversa, 'humano', 'Atendente respondeu pelo painel');
    }
    return this.conversas.adicionar(conversa, 'atendente', corpo.texto);
  }

  @Get('ordens')
  async ordens(@Param('slug') slug: string) {
    const oficina = await this.oficinas.porSlug(slug);
    return this.oficinas.listarOrdens(oficina.id);
  }

  @Get('agendamentos')
  async agendamentos(@Param('slug') slug: string) {
    const oficina = await this.oficinas.porSlug(slug);
    return this.oficinas.listarAgendamentos(oficina.id);
  }

  /** Eventos em tempo real (Server-Sent Events) para o painel e o simulador. */
  @Sse('eventos')
  eventosDaOficina(@Param('slug') slug: string): Observable<MessageEvent> {
    return from(this.oficinas.porSlug(slug)).pipe(
      mergeMap((oficina) => this.eventos.daOficina(oficina.id)),
    );
  }
}
