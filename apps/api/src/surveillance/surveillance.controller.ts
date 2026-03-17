import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { SurveillanceService } from './surveillance.service';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('surveillance')
export class SurveillanceController {
  constructor(private readonly surveillance: SurveillanceService) {}

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('symptoms')
  async symptoms(@Query('wardId') wardId?: string, @Query('zoneId') zoneId?: string, @Query('days') days?: string) {
    return await this.surveillance.symptomTrends({ wardId, zoneId, days: days ? Number(days) : 30 });
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('wards')
  async wards(@Query('zoneId') zoneId?: string, @Query('days') days?: string) {
    return await this.surveillance.wardMonitoring({ zoneId, days: days ? Number(days) : 30 });
  }
}

