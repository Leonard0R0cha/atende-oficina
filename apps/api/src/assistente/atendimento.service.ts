import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConversasService } from '../conversas/conversas.service';
import { EventosService } from '../conversas/eventos.service';
import { FILA, type FilaAtendimento, type TarefaAtendimento } from '../fila/fila';
import { OficinaService } from '../oficina/oficina.service';
import { ASSISTENTE, type Assistente } from './assistente';
import { criarFerramentas } from './ferramentas';

export const RELOGIO = Symbol('RELOGIO');
export type Relogio = () => Date;

const MENSAGEM_FALHA =
  'Desculpe, tive um problema para responder agora. Já avisei a equipe e um atendente vai continuar por aqui.';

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
    private readonly oficinas: OficinaService,
    private readonly eventos: EventosService,
  ) {}

  onModuleInit(): void {
    this.fila.aoProcessar((tarefa) => this.processar(tarefa));
    this.logger.log(`Assistente ativo: ${this.assistente.nome}`);
  }

  async processar({ conversaId, mensagemId }: TarefaAtendimento): Promise<void> {
    const ultima = await this.conversas.ultimaDoCliente(conversaId);
    // Cliente mandou várias mensagens seguidas: responde só a última, que já vê as anteriores.
    if (!ultima || ultima.id !== mensagemId) return;

    const conversa = await this.conversas.porIdSemTenant(conversaId);
    if (conversa.modo === 'humano') return;

    const oficina = await this.oficinas.porId(conversa.oficinaId);
    const historico = await this.conversas.historico(conversaId);
    const agora = this.relogio();

    this.eventos.emitir({ tipo: 'digitando', oficinaId: oficina.id, conversaId, telefone: conversa.telefone });

    try {
      const resposta = await this.assistente.responder({
        oficina,
        conversa,
        historico,
        agora,
        ferramentas: criarFerramentas(
          { oficinas: this.oficinas, conversas: this.conversas },
          { oficina, conversa, agora: this.relogio },
        ),
      });

      if (resposta.recusou) {
        await this.conversas.definirModo(conversa, 'humano', 'O assistente não pôde responder');
        await this.conversas.adicionar(conversa, 'assistente', 'Vou passar sua mensagem para um atendente, ele te responde em instantes.');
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
