import { Injectable, type MessageEvent } from '@nestjs/common';
import { filter, map, Observable, Subject } from 'rxjs';
import type { Conversa, Mensagem } from '../database/schema';

export type Evento =
  | { tipo: 'mensagem'; oficinaId: string; conversaId: string; telefone: string; mensagem: Mensagem }
  | { tipo: 'conversa'; oficinaId: string; conversa: Conversa }
  | { tipo: 'digitando'; oficinaId: string; conversaId: string; telefone: string };

/**
 * Barramento de eventos em memória, entregue ao painel e ao simulador via SSE.
 * Com mais de uma instância da API, trocar por Redis Pub/Sub.
 */
@Injectable()
export class EventosService {
  private readonly eventos = new Subject<Evento>();

  emitir(evento: Evento): void {
    this.eventos.next(evento);
  }

  daOficina(oficinaId: string): Observable<MessageEvent> {
    return this.eventos.pipe(
      filter((e) => e.oficinaId === oficinaId),
      map((e) => ({ type: e.tipo, data: e })),
    );
  }

  todos(): Observable<Evento> {
    return this.eventos.asObservable();
  }
}
