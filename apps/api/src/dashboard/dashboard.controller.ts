import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('overview')
  async overview(
    @Query('zoneId') zoneId?: string,
    @Query('wardId') wardId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    // NOTE: ISO strings expected; invalid dates will become "Invalid Date" which Prisma will reject -> surface as 400.
    const fromDate = from ? new Date(from) : undefined;
    const toDate = to ? new Date(to) : undefined;
    return await this.dashboard.overview({ zoneId, wardId, from: fromDate, to: toDate });
  }
}

