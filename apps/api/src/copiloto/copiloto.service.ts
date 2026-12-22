import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { AgendaService } from '../agenda/agenda.service';
import { RELOGIO, type Relogio } from '../comum/relogio';
import type { Oficina } from '../database/schema';
import { EstoqueService } from '../estoque/estoque.service';
import { OrcamentosService } from '../orcamentos/orcamentos.service';
import { OrdensService } from '../ordens/ordens.service';
import { COPILOTO, type Copiloto, type MensagemCopiloto } from './copiloto';
import { criarFerramentasCopiloto } from './ferramentas-copiloto';

@Injectable()
export class CopilotoService {
  private readonly logger = new Logger(CopilotoService.name);

  constructor(
    @Inject(COPILOTO) private readonly copiloto: Copiloto,
    private readonly estoque: EstoqueService,
    private readonly ordens: OrdensService,
    private readonly agenda: AgendaService,
    private readonly orcamentos: OrcamentosService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  /** A conversa fica no navegador; cada pergunta manda o histórico curto junto. */
  async responder(oficina: Oficina, mensagens: MensagemCopiloto[]) {
    const { ferramentas, rascunho } = criarFerramentasCopiloto(
      { estoque: this.estoque, ordens: this.ordens, agenda: this.agenda, orcamentos: this.orcamentos },
      { oficina },
    );
    try {
      const r = await this.copiloto.responder({ oficina, mensagens, ferramentas, agora: this.relogio() });
      if (r.recusou) {
        return { texto: 'Não consigo ajudar com esse pedido. Tente perguntar de outro jeito.', rascunho: null, ferramentasUsadas: r.ferramentasUsadas };
      }
      return { texto: r.texto, rascunho: rascunho() ?? null, ferramentasUsadas: r.ferramentasUsadas };
    } catch (erro) {
      this.logger.error({ err: erro }, 'Falha no assistente interno');
      throw new ServiceUnavailableException('O assistente não respondeu agora. Tente de novo em instantes.');
    }
  }
}
