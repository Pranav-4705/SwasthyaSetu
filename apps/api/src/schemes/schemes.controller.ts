import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { SchemesService } from './schemes.service';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('schemes')
export class SchemesController {
  constructor(private readonly schemes: SchemesService) {}

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('overview')
  async overview() {
    return await this.schemes.overview();
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get('eligible')
  async eligible(@Query('scheme') scheme?: string, @Query('limit') limit?: string) {
    return await this.schemes.eligibleBeneficiaries({ schemeCode: scheme, limit: limit ? Number(limit) : 50 });
  }
}

