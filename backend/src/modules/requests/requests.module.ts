import { Module } from '@nestjs/common';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';
import { RequestNumberService } from './domain/request-number.service';
import { SlaService } from './domain/sla.service';
import { WorkflowModule } from '../workflow/workflow.module';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { GeoZonesModule } from '../geozones/geozones.module';

@Module({
  imports: [WorkflowModule, AuthModule, AuditModule, GeoZonesModule],
  controllers: [RequestsController],
  providers: [RequestsService, RequestNumberService, SlaService],
  exports: [RequestsService],
})
export class RequestsModule {}
