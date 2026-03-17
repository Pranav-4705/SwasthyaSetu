import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { AnalyticsService } from './analytics.service';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('zones')
  async zones() {
    return await this.analytics.zoneWiseIndicators();
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('wards')
  async wards(@Query('zoneId') zoneId?: string) {
    return await this.analytics.wardWiseIndicators({ zoneId });
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('vulnerable')
  async vulnerable(@Query('zoneId') zoneId?: string, @Query('wardId') wardId?: string, @Query('limit') limit?: string) {
    return await this.analytics.vulnerableLists({
      zoneId,
      wardId,
      limit: limit ? Number(limit) : 25,
    });
  }
}

