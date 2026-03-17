import { Module } from '@nestjs/common';
import { IntelligenceController } from './intelligence.controller';
import { IntelligenceService } from './intelligence.service';
import { AiClient } from './clients/ai.client';
import { CacheService } from './services/cache.service';

@Module({
  controllers: [IntelligenceController],
  providers: [IntelligenceService, AiClient, CacheService],
  exports: [IntelligenceService],
})
export class IntelligenceModule {}

