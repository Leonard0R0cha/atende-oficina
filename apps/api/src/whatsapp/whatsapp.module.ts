import { Module } from '@nestjs/common';
import { ConversasModule } from '../conversas/conversas.module';
import { OficinasModule } from '../oficinas/oficinas.module';
import { WhatsappController } from './whatsapp.controller';

@Module({
  imports: [ConversasModule, OficinasModule],
  controllers: [WhatsappController],
})
export class WhatsappModule {}
