import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AlertsService } from './alerts.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { z } from 'zod';

const AssignSchema = z.object({ userId: z.string().min(1) });
const StatusSchema = z.object({ status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']) });
const InterventionSchema = z.object({
  assignedToUserId: z.string().min(1).optional(),
  status: z.enum(['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).default('PLANNED'),
  notes: z.string().optional(),
});

@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('alerts')
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER', 'HOSPITAL_STAFF')
  @Get()
  async list(
    @Query('q') q?: string,
    @Query('severity') severity?: string,
    @Query('status') status?: string,
    @Query('wardId') wardId?: string,
    @Query('zoneId') zoneId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const p = page ? Math.max(1, Number(page)) : 1;
    const ps = pageSize ? Math.min(100, Math.max(1, Number(pageSize))) : 20;
    return await this.alerts.list({ q, severity, status, wardId, zoneId, page: p, pageSize: ps });
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Post(':id/assign')
  async assign(@Req() req: any, @Param('id') id: string, @Body(new ZodValidationPipe(AssignSchema)) body: z.infer<typeof AssignSchema>) {
    return await this.alerts.assignUser({ alertId: id, userId: body.userId, actorUserId: req.user.id });
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER', 'HOSPITAL_STAFF')
  @Post(':id/status')
  async status(@Req() req: any, @Param('id') id: string, @Body(new ZodValidationPipe(StatusSchema)) body: z.infer<typeof StatusSchema>) {
    return await this.alerts.setStatus({ alertId: id, status: body.status, actorUserId: req.user.id });
  }

  @Roles('SUPER_ADMIN', 'ADMIN', 'MEDICAL_OFFICER')
  @Post(':id/interventions')
  async intervention(
    @Req() req: any,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(InterventionSchema)) body: z.infer<typeof InterventionSchema>,
  ) {
    return await this.alerts.createIntervention({
      alertId: id,
      assignedToUserId: body.assignedToUserId,
      status: body.status,
      notes: body.notes,
      actorUserId: req.user.id,
    });
  }
}

