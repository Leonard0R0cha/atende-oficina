import { Module } from '@nestjs/common';
import { OficinaPorSlugPipe } from './oficina-por-slug.pipe';
import { OficinasController } from './oficinas.controller';
import { OficinasService } from './oficinas.service';

@Module({
  controllers: [OficinasController],
  providers: [OficinasService, OficinaPorSlugPipe],
  exports: [OficinasService, OficinaPorSlugPipe],
})
export class OficinasModule {}
