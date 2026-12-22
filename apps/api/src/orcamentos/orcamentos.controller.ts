import { BadRequestException, Body, Controller, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import type { Oficina } from '../database/schema';
import { OficinaPorSlugPipe } from '../oficinas/oficina-por-slug.pipe';
import { itemPedido, OrcamentoInvalidoError, OrcamentosService } from './orcamentos.service';

const pedidoOrcamento = z.object({
  ordemId: z.string().uuid(),
  itens: z.array(itemPedido).min(1, 'adicione pelo menos um item').max(30),
  observacao: z.string().trim().max(500).optional(),
});

const pedidoRascunho = z.object({
  ordemId: z.string().uuid().optional(),
  itens: z.array(itemPedido).max(30),
});

/** Lado da oficina. Em produção ficaria atrás de autenticação, como o painel. */
@Controller('api/oficinas/:slug/orcamentos')
export class OrcamentosController {
  constructor(private readonly orcamentos: OrcamentosService) {}

  /** Recalcula um rascunho (o painel chama quando o mecânico muda uma quantidade). */
  @Post('rascunho')
  rascunho(@Param('slug', OficinaPorSlugPipe) oficina: Oficina, @Body({ schema: pedidoRascunho }) corpo: z.infer<typeof pedidoRascunho>) {
    return this.traduzirErro(() => this.orcamentos.montar(oficina.id, corpo.itens, corpo.ordemId));
  }

  @Post()
  enviar(@Param('slug', OficinaPorSlugPipe) oficina: Oficina, @Body({ schema: pedidoOrcamento }) corpo: z.infer<typeof pedidoOrcamento>) {
    return this.traduzirErro(() => this.orcamentos.enviar(oficina, corpo));
  }

  private async traduzirErro<T>(acao: () => Promise<T>): Promise<T> {
    try {
      return await acao();
    } catch (erro) {
      if (erro instanceof OrcamentoInvalidoError) throw new BadRequestException(erro.message);
      throw erro;
    }
  }
}
