import { Module } from '@nestjs/common';
import { BrigadesService } from './brigades.service';
import { BrigadesController } from './brigades.controller';

@Module({
  controllers: [BrigadesController],
  providers: [BrigadesService],
  exports: [BrigadesService],
})
export class BrigadesModule {}
