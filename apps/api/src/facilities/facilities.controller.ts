import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FacilitiesService } from './facilities.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('facilities')
export class FacilitiesController {
  constructor(private readonly facilities: FacilitiesService) {}

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER', 'HOSPITAL_STAFF')
  @Get()
  async list(
    @Query('q') q?: string,
    @Query('wardId') wardId?: string,
    @Query('zoneId') zoneId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const p = page ? Math.max(1, Number(page)) : 1;
    const ps = pageSize ? Math.min(100, Math.max(1, Number(pageSize))) : 20;
    return await this.facilities.list({ q, wardId, zoneId, page: p, pageSize: ps });
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER', 'HOSPITAL_STAFF')
  @Get(':id/beds-summary')
  async beds(@Param('id') id: string) {
    return await this.facilities.bedsSummary(id);
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER', 'HOSPITAL_STAFF')
  @Get(':id/inventory')
  async inventory(@Param('id') id: string, @Query('type') type?: string) {
    return await this.facilities.inventory({ facilityId: id, type });
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER', 'HOSPITAL_STAFF')
  @Get('alerts/low-stock')
  async lowStock(@Query('wardId') wardId?: string, @Query('zoneId') zoneId?: string) {
    return await this.facilities.lowStockAndMaintenance({ wardId, zoneId });
  }
}

