import { Module } from '@nestjs/common';
import { InterventionQueueController } from './intervention-queue.controller';
import { InterventionQueueService } from './intervention-queue.service';
import { IntelligenceModule } from '../intelligence/intelligence.module';

@Module({
  imports: [IntelligenceModule],
  controllers: [InterventionQueueController],
  providers: [InterventionQueueService],
})
export class InterventionQueueModule {}

