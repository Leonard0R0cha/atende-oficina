import { Module } from '@nestjs/common';
import { OficinasModule } from '../oficinas/oficinas.module';
import { ConversasController } from './conversas.controller';
import { ConversasService } from './conversas.service';
import { EventosService } from './eventos.service';

@Module({
  imports: [OficinasModule],
  controllers: [ConversasController],
  providers: [ConversasService, EventosService],
  exports: [ConversasService, EventosService],
})
export class ConversasModule {}
