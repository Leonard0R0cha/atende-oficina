import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { ASSISTENTE, type Assistente } from '../assistente/assistente';
import { CONEXAO_DB, type ConexaoDb } from '../db/database';
import { FILA, type FilaAtendimento } from '../fila/fila';

@Controller('api/saude')
export class SaudeController {
  constructor(
    @Inject(CONEXAO_DB) private readonly conexao: ConexaoDb,
    @Inject(FILA) private readonly fila: FilaAtendimento,
    @Inject(ASSISTENTE) private readonly assistente: Assistente,
  ) {}

  @Get()
  async verificar() {
    try {
      await this.conexao.db.execute(sql`select 1`);
    } catch {
      throw new ServiceUnavailableException({ status: 'erro', banco: 'indisponível' });
    }
    return {
      status: 'ok',
      banco: this.conexao.driver,
      fila: this.fila.tipo,
      assistente: this.assistente.nome,
    };
  }
}
