import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { DB, type Db } from '../database/database';
import {
  conversas,
  mensagens,
  type AutorMensagem,
  type Conversa,
  type Mensagem,
} from '../database/schema';
import { EventosService } from './eventos.service';

@Injectable()
export class ConversasService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly eventos: EventosService,
  ) {}

  /** Registra a mensagem que chegou do cliente, criando a conversa se for a primeira. */
  async registrarEntrada(entrada: {
    oficinaId: string;
    telefone: string;
    nome?: string;
    texto: string;
  }): Promise<{ conversa: Conversa; mensagem: Mensagem }> {
    const conversa = await this.abrir(entrada.oficinaId, entrada.telefone, entrada.nome);
    const mensagem = await this.adicionar(conversa, 'cliente', entrada.texto);
    return { conversa, mensagem };
  }

  /** Conversa com o telefone, criada se ainda não existir (a oficina também inicia conversas). */
  async abrir(oficinaId: string, telefone: string, nome?: string): Promise<Conversa> {
    const [conversa] = await this.db
      .insert(conversas)
      .values({
        oficinaId,
        telefone,
        nomeContato: nome ?? null,
      })
      .onConflictDoUpdate({
        target: [conversas.oficinaId, conversas.telefone],
        set: {
          atualizadaEm: sql`now()`,
          nomeContato: sql`coalesce(excluded.nome_contato, ${conversas.nomeContato})`,
        },
      })
      .returning();
    if (!conversa) throw new Error('Falha ao registrar conversa');
    return conversa;
  }

  async adicionar(conversa: Conversa, autor: AutorMensagem, texto: string): Promise<Mensagem> {
    const mensagem = await this.db.transaction(async (tx) => {
      const [nova] = await tx.insert(mensagens).values({ conversaId: conversa.id, autor, texto }).returning();
      await tx.update(conversas).set({ atualizadaEm: sql`now()` }).where(eq(conversas.id, conversa.id));
      return nova!;
    });

    // Só avisa o painel depois do commit.
    this.eventos.emitir({
      tipo: 'mensagem',
      oficinaId: conversa.oficinaId,
      conversaId: conversa.id,
      telefone: conversa.telefone,
      mensagem,
    });
    return mensagem;
  }

  async porId(oficinaId: string, conversaId: string): Promise<Conversa> {
    const conversa = await this.db.query.conversas.findFirst({
      where: and(eq(conversas.id, conversaId), eq(conversas.oficinaId, oficinaId)),
    });
    if (!conversa) throw new NotFoundException('Conversa não encontrada');
    return conversa;
  }

  /** Uso interno do worker, que recebe só o id da conversa pela fila. */
  async porIdSemTenant(conversaId: string): Promise<Conversa> {
    const conversa = await this.db.query.conversas.findFirst({ where: eq(conversas.id, conversaId) });
    if (!conversa) throw new NotFoundException('Conversa não encontrada');
    return conversa;
  }

  /** Últimas mensagens em ordem cronológica. */
  async historico(conversaId: string, limite = 40): Promise<Mensagem[]> {
    const recentes = await this.db.query.mensagens.findMany({
      where: eq(mensagens.conversaId, conversaId),
      orderBy: [desc(mensagens.criadaEm), desc(mensagens.id)],
      limit: limite,
    });
    return recentes.reverse();
  }

  async listar(oficinaId: string) {
    // Última mensagem de cada conversa, só das conversas desta oficina.
    const ultima = this.db
      .selectDistinctOn([mensagens.conversaId], {
        conversaId: mensagens.conversaId,
        texto: mensagens.texto,
        autor: mensagens.autor,
        criadaEm: mensagens.criadaEm,
      })
      .from(mensagens)
      .innerJoin(conversas, eq(conversas.id, mensagens.conversaId))
      .where(eq(conversas.oficinaId, oficinaId))
      .orderBy(mensagens.conversaId, desc(mensagens.criadaEm))
      .as('ultima');

    const linhas = await this.db
      .select({
        conversa: conversas,
        texto: ultima.texto,
        autor: ultima.autor,
        criadaEm: ultima.criadaEm,
      })
      .from(conversas)
      .leftJoin(ultima, eq(ultima.conversaId, conversas.id))
      .where(eq(conversas.oficinaId, oficinaId))
      .orderBy(desc(conversas.atualizadaEm));

    return linhas.map(({ conversa, texto, autor, criadaEm }) => ({
      ...conversa,
      ultimaMensagem: texto !== null ? { texto, autor, criadaEm } : null,
    }));
  }

  async definirModo(conversa: Conversa, modo: Conversa['modo'], motivo?: string): Promise<Conversa> {
    const [atualizada] = await this.db
      .update(conversas)
      .set({ modo, motivoTransferencia: modo === 'humano' ? (motivo ?? null) : null })
      .where(eq(conversas.id, conversa.id))
      .returning();
    this.eventos.emitir({ tipo: 'conversa', oficinaId: conversa.oficinaId, conversa: atualizada! });
    return atualizada!;
  }
}
