import { Module } from '@nestjs/common';
import { GeoZonesService } from './geozones.service';
import { GeoZonesController } from './geozones.controller';

@Module({
  controllers: [GeoZonesController],
  providers: [GeoZonesService],
  exports: [GeoZonesService],
})
export class GeoZonesModule {}
