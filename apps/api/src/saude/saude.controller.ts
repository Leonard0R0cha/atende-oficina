import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { ENV, type Env } from '../config/env';
import { CONEXAO_DB, type ConexaoDb } from '../database/database';
import { FILA, type FilaAtendimento } from '../fila/fila';

@Controller('api/saude')
export class SaudeController {
  constructor(
    @Inject(CONEXAO_DB) private readonly conexao: ConexaoDb,
    @Inject(FILA) private readonly fila: FilaAtendimento,
    @Inject(ENV) private readonly env: Env,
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
      assistente: this.env.ASSISTENTE,
    };
  }
}
