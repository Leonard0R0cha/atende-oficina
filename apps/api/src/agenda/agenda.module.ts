import { Module } from '@nestjs/common';
import { ClientesModule } from '../clientes/clientes.module';
import { OficinasModule } from '../oficinas/oficinas.module';
import { AgendaController } from './agenda.controller';
import { AgendaService } from './agenda.service';

@Module({
  imports: [ClientesModule, OficinasModule],
  controllers: [AgendaController],
  providers: [AgendaService],
  exports: [AgendaService],
})
export class AgendaModule {}
