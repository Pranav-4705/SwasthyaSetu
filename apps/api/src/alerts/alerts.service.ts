import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class AlertsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(params: {
    q?: string;
    severity?: string;
    status?: string;
    wardId?: string;
    zoneId?: string;
    page: number;
    pageSize: number;
  }) {
    const q = params.q?.trim();
    const where: Prisma.AlertWhereInput = {
      ...(params.severity ? { severity: params.severity as any } : {}),
      ...(params.status ? { status: params.status as any } : {}),
      ...(params.wardId ? { wardId: params.wardId } : {}),
      ...(params.zoneId ? { zoneId: params.zoneId } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
              { ward: { name: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.alert.count({ where }),
      this.prisma.alert.findMany({
        where,
        orderBy: [{ severity: 'desc' }, { updatedAt: 'desc' }],
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
        include: {
          ward: { include: { zone: true } },
          zone: true,
          assignments: { include: { user: true } },
          interventions: { include: { assignedTo: true }, orderBy: { updatedAt: 'desc' } },
          createdBy: true,
        },
      }),
    ]);

    return { total, items };
  }

  async setStatus(params: { alertId: string; status: string; actorUserId: string }) {
    const updated = await this.prisma.alert.update({
      where: { id: params.alertId },
      data: { status: params.status as any },
    }).catch(() => null);
    if (!updated) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Alert not found' });

    await this.prisma.auditLog.create({
      data: {
        userId: params.actorUserId,
        action: 'ALERT_STATUS_UPDATED',
        entity: 'Alert',
        entityId: params.alertId,
        metadata: { status: params.status },
      },
    });
    return updated;
  }

  async assignUser(params: { alertId: string; userId: string; actorUserId: string }) {
    const alert = await this.prisma.alert.findUnique({ where: { id: params.alertId } });
    if (!alert) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Alert not found' });
    const user = await this.prisma.user.findUnique({ where: { id: params.userId } });
    if (!user) throw new BadRequestException({ code: 'INVALID_USER', message: 'Assignee not found' });

    await this.prisma.alertAssignment.upsert({
      where: { alertId_userId: { alertId: params.alertId, userId: params.userId } },
      create: { alertId: params.alertId, userId: params.userId },
      update: {},
    });
    await this.prisma.auditLog.create({
      data: {
        userId: params.actorUserId,
        action: 'ALERT_ASSIGNED',
        entity: 'Alert',
        entityId: params.alertId,
        metadata: { assignedTo: params.userId },
      },
    });
    return { ok: true };
  }

  async createIntervention(params: {
    alertId: string;
    assignedToUserId?: string;
    status: string;
    notes?: string;
    actorUserId: string;
  }) {
    const alert = await this.prisma.alert.findUnique({ where: { id: params.alertId } });
    if (!alert) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Alert not found' });

    const intervention = await this.prisma.intervention.create({
      data: {
        alertId: params.alertId,
        assignedToUserId: params.assignedToUserId,
        status: params.status as any,
        notes: params.notes,
        actedAt: params.status === 'COMPLETED' ? new Date() : undefined,
      },
      include: { assignedTo: true },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: params.actorUserId,
        action: 'INTERVENTION_CREATED',
        entity: 'Intervention',
        entityId: intervention.id,
        metadata: { alertId: params.alertId },
      },
    });
    return intervention;
  }
}

