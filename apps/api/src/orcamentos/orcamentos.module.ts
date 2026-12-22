import { Module } from '@nestjs/common';
import { ConversasModule } from '../conversas/conversas.module';
import { EstoqueModule } from '../estoque/estoque.module';
import { OficinasModule } from '../oficinas/oficinas.module';
import { OrdensModule } from '../ordens/ordens.module';
import { OrcamentosController } from './orcamentos.controller';
import { OrcamentosService } from './orcamentos.service';

@Module({
  imports: [ConversasModule, EstoqueModule, OficinasModule, OrdensModule],
  controllers: [OrcamentosController],
  providers: [OrcamentosService],
  exports: [OrcamentosService],
})
export class OrcamentosModule {}
