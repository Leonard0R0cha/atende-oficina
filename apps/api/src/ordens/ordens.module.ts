import { Module } from '@nestjs/common';
import { ClientesModule } from '../clientes/clientes.module';
import { OficinasModule } from '../oficinas/oficinas.module';
import { OrdensController } from './ordens.controller';
import { OrdensService } from './ordens.service';

@Module({
  imports: [ClientesModule, OficinasModule],
  controllers: [OrdensController],
  providers: [OrdensService],
  exports: [OrdensService],
})
export class OrdensModule {}
