import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { IntelligenceService } from './intelligence.service';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('intelligence')
export class IntelligenceController {
  constructor(private readonly intel: IntelligenceService) {}

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('outbreak')
  async outbreak(
    @Query('scope') scope: any,
    @Query('scopeId') scopeId?: string,
    @Query('windowDays') windowDays?: string,
    @Query('baselineDays') baselineDays?: string,
  ) {
    return await this.intel.outbreakEarlyWarning({
      scope: (scope ?? 'CITY') as any,
      scopeId,
      windowDays: windowDays ? Math.min(28, Math.max(3, Number(windowDays))) : 7,
      baselineDays: baselineDays ? Math.min(90, Math.max(14, Number(baselineDays))) : 28,
    });
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('beneficiaries')
  async beneficiaries(@Query('scope') scope: any, @Query('scopeId') scopeId?: string, @Query('limit') limit?: string) {
    return await this.intel.prioritizeBeneficiaries({
      scope: (scope ?? 'CITY') as any,
      scopeId,
      limit: limit ? Math.min(200, Math.max(10, Number(limit))) : 50,
    });
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('heatmap')
  async heatmap(@Query('scope') scope: any, @Query('scopeId') scopeId?: string) {
    return await this.intel.riskHeatmap({ scope: (scope ?? 'CITY') as any, scopeId });
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('forecast')
  async forecast(
    @Query('scope') scope: any,
    @Query('scopeId') scopeId?: string,
    @Query('series') series?: string,
    @Query('horizonDays') horizonDays?: string,
  ) {
    const h = (horizonDays ? Number(horizonDays) : 7) as 7 | 14;
    return await this.intel.forecasting({
      scope: (scope ?? 'CITY') as any,
      scopeId,
      series: (series === 'NCD' ? 'NCD' : 'COMMUNICABLE') as any,
      horizonDays: h === 14 ? 14 : 7,
    });
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('action-cards')
  async actionCards(@Query('scope') scope: any, @Query('scopeId') scopeId?: string) {
    return await this.intel.actionCards({ scope: (scope ?? 'CITY') as any, scopeId });
  }
}

