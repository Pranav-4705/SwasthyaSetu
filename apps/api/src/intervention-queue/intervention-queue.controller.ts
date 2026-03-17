import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { InterventionQueueService } from './intervention-queue.service';

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('intervention-queue')
export class InterventionQueueController {
  constructor(private readonly queue: InterventionQueueService) {}

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Get()
  async list(@Query('zoneId') zoneId?: string, @Query('wardId') wardId?: string) {
    return await this.queue.queue({ zoneId, wardId });
  }
}

