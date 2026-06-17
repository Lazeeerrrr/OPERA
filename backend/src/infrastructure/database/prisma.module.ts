import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { EventStoreModule } from '@common/event-sourcing/event-store.module';

@Global()
@Module({
  imports: [EventStoreModule],
  providers: [PrismaService],
  exports: [PrismaService, EventStoreModule],
})
export class PrismaModule {}
