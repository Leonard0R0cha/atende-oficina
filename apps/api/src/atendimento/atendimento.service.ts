import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { AgendaService } from '../agenda/agenda.service';
import { ConversasService } from '../conversas/conversas.service';
import { EventosService } from '../conversas/eventos.service';
import { FILA, type FilaAtendimento, type TarefaAtendimento } from '../fila/fila';
import { OficinasService } from '../oficinas/oficinas.service';
import { OrdensService } from '../ordens/ordens.service';
import { ASSISTENTE, type Assistente } from './assistente/assistente';
import { criarFerramentas } from './assistente/ferramentas';

export const RELOGIO = Symbol('RELOGIO');
export type Relogio = () => Date;

const MENSAGEM_FALHA =
  'Desculpe, tive um problema para responder agora. Já avisei a equipe e um atendente vai continuar por aqui.';
const MENSAGEM_RECUSA = 'Vou passar sua mensagem para um atendente, ele te responde em instantes.';

/**
 * Consome a fila: para cada mensagem do cliente, decide se o assistente
 * responde, gera a resposta e grava. Erros não chegam ao cliente como silêncio:
 * a conversa passa para um humano.
 */
@Injectable()
export class AtendimentoService implements OnModuleInit {
  private readonly logger = new Logger('AtendimentoService');

  constructor(
    @Inject(FILA) private readonly fila: FilaAtendimento,
    @Inject(ASSISTENTE) private readonly assistente: Assistente,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly conversas: ConversasService,
    private readonly oficinas: OficinasService,
    private readonly ordens: OrdensService,
    private readonly agenda: AgendaService,
    private readonly eventos: EventosService,
  ) {}

  onModuleInit(): void {
    this.fila.aoProcessar((tarefa) => this.processar(tarefa));
    this.logger.log(`Assistente ativo: ${this.assistente.nome}`);
  }

  async processar({ conversaId, mensagemId }: TarefaAtendimento): Promise<void> {
    const conversa = await this.conversas.porIdSemTenant(conversaId);
    if (conversa.modo === 'humano') return;

    const historico = await this.conversas.historico(conversaId);
    // Só responde se a mensagem da tarefa for a última da conversa. Isso cobre
    // dois casos: o cliente mandou outras logo depois (a última tarefa responde
    // todas de uma vez) e a fila entregou a mesma tarefa de novo (já respondida).
    if (historico.at(-1)?.id !== mensagemId) return;

    const oficina = await this.oficinas.porId(conversa.oficinaId);
    this.eventos.emitir({ tipo: 'digitando', oficinaId: oficina.id, conversaId, telefone: conversa.telefone });

    try {
      const resposta = await this.assistente.responder({
        oficina,
        conversa,
        historico,
        agora: this.relogio(),
        ferramentas: criarFerramentas(
          { ordens: this.ordens, agenda: this.agenda, conversas: this.conversas },
          { oficina, conversa, agora: this.relogio },
        ),
      });

      if (resposta.recusou) {
        await this.conversas.definirModo(conversa, 'humano', 'O assistente não pôde responder');
        await this.conversas.adicionar(conversa, 'assistente', MENSAGEM_RECUSA);
        return;
      }
      await this.conversas.adicionar(conversa, 'assistente', resposta.texto);
    } catch (erro) {
      this.logger.error({ err: erro, conversaId }, 'Falha ao gerar resposta');
      await this.conversas.definirModo(conversa, 'humano', 'Erro no assistente');
      await this.conversas.adicionar(conversa, 'assistente', MENSAGEM_FALHA);
    }
  }
}
