import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class HouseholdsService {
  constructor(private readonly prisma: PrismaService) {}

  async listAssignedHouseholds(userId: string, params: { q?: string; page: number; pageSize: number }) {
    const q = params.q?.trim();
    const where: Prisma.HouseholdWhereInput = {
      assignments: { some: { userId, active: true } },
      ...(q
        ? {
            OR: [
              { householdCode: { contains: q, mode: 'insensitive' } },
              { addressLine1: { contains: q, mode: 'insensitive' } },
              { addressLine2: { contains: q, mode: 'insensitive' } },
              { ward: { name: { contains: q, mode: 'insensitive' } } },
              { slumCluster: { name: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.household.count({ where }),
      this.prisma.household.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
        include: {
          ward: { include: { zone: true } },
          slumCluster: true,
          citizens: { select: { id: true, fullName: true, sex: true, dateOfBirth: true } },
          visits: { orderBy: { visitDate: 'desc' }, take: 1 },
        },
      }),
    ]);

    return { total, items };
  }

  async getHouseholdDetail(userId: string, householdId: string) {
    const hh = await this.prisma.household.findUnique({
      where: { id: householdId },
      include: {
        ward: { include: { zone: true } },
        slumCluster: true,
        citizens: {
          include: {
            pregnancies: { orderBy: { updatedAt: 'desc' }, take: 1 },
            childRecords: { orderBy: { updatedAt: 'desc' }, take: 1 },
            adolescentRecords: { orderBy: { updatedAt: 'desc' }, take: 1 },
            elderlyRecords: { orderBy: { updatedAt: 'desc' }, take: 1 },
            immunizations: { orderBy: { updatedAt: 'desc' }, take: 10 },
            nutritionRecords: { orderBy: { recordedAt: 'desc' }, take: 5 },
            diseaseCases: { orderBy: { reportedAt: 'desc' }, take: 10 },
          },
        },
        visits: { orderBy: { visitDate: 'desc' }, take: 20, include: { worker: true } },
      },
    });
    if (!hh) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Household not found' });

    const canAccess = await this.prisma.householdAssignment.findFirst({
      where: { householdId, userId, active: true },
      select: { id: true },
    });
    if (!canAccess) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Not assigned to this household' });

    return hh;
  }

  async createVisit(params: {
    userId: string;
    householdId: string;
    visitDate: Date;
    notes?: string;
    nextFollowUpAt?: Date;
    symptomsJson?: any;
    maternalUpdates?: Array<{ citizenId: string; isHighRisk?: boolean; ancVisits?: number; hb?: number }>;
    childUpdates?: Array<{ citizenId: string; stuntingRisk?: boolean; wastingRisk?: boolean; muacMm?: number }>;
    adolescentUpdates?: Array<{ citizenId: string; anemiaRisk?: boolean; mentalHealthFlags?: string }>;
    elderlyUpdates?: Array<{ citizenId: string; fallRisk?: boolean; ncdRisk?: boolean; followUpNeeded?: boolean }>;
  }) {
    const assigned = await this.prisma.householdAssignment.findFirst({
      where: { householdId: params.householdId, userId: params.userId, active: true },
      select: { id: true },
    });
    if (!assigned) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Not assigned to this household' });

    return await this.prisma.$transaction(async (tx) => {
      const visit = await tx.householdVisit.create({
        data: {
          householdId: params.householdId,
          workerId: params.userId,
          visitDate: params.visitDate,
          notes: params.notes,
          nextFollowUpAt: params.nextFollowUpAt,
          symptomsJson: params.symptomsJson,
        },
      });

      for (const upd of params.maternalUpdates ?? []) {
        const existing = await tx.pregnancy.findFirst({
          where: { citizenId: upd.citizenId },
          orderBy: { updatedAt: 'desc' },
        });
        if (existing) {
          await tx.pregnancy.update({
            where: { id: existing.id },
            data: {
              isHighRisk: upd.isHighRisk ?? existing.isHighRisk,
              ancVisits: typeof upd.ancVisits === 'number' ? upd.ancVisits : existing.ancVisits,
              hb: typeof upd.hb === 'number' ? upd.hb : existing.hb,
            },
          });
        } else {
          await tx.pregnancy.create({
            data: {
              citizenId: upd.citizenId,
              isHighRisk: upd.isHighRisk ?? false,
              ancVisits: upd.ancVisits ?? 0,
              hb: upd.hb,
            },
          });
        }
      }

      for (const upd of params.childUpdates ?? []) {
        const existing = await tx.childRecord.findFirst({ where: { citizenId: upd.citizenId } });
        if (existing) {
          await tx.childRecord.update({
            where: { id: existing.id },
            data: { stuntingRisk: upd.stuntingRisk, wastingRisk: upd.wastingRisk },
          });
        } else {
          await tx.childRecord.create({
            data: { citizenId: upd.citizenId, stuntingRisk: upd.stuntingRisk ?? false, wastingRisk: upd.wastingRisk ?? false },
          });
        }
        if (typeof upd.muacMm === 'number') {
          await tx.nutritionRecord.create({ data: { citizenId: upd.citizenId, muacMm: upd.muacMm } });
        }
      }

      for (const upd of params.adolescentUpdates ?? []) {
        const existing = await tx.adolescentRecord.findFirst({ where: { citizenId: upd.citizenId } });
        if (existing) {
          await tx.adolescentRecord.update({ where: { id: existing.id }, data: { anemiaRisk: upd.anemiaRisk, mentalHealthFlags: upd.mentalHealthFlags } });
        } else {
          await tx.adolescentRecord.create({ data: { citizenId: upd.citizenId, anemiaRisk: upd.anemiaRisk ?? false, mentalHealthFlags: upd.mentalHealthFlags } });
        }
      }

      for (const upd of params.elderlyUpdates ?? []) {
        const existing = await tx.elderlyRecord.findFirst({ where: { citizenId: upd.citizenId } });
        if (existing) {
          await tx.elderlyRecord.update({ where: { id: existing.id }, data: { fallRisk: upd.fallRisk, ncdRisk: upd.ncdRisk, followUpNeeded: upd.followUpNeeded } });
        } else {
          await tx.elderlyRecord.create({ data: { citizenId: upd.citizenId, fallRisk: upd.fallRisk ?? false, ncdRisk: upd.ncdRisk ?? false, followUpNeeded: upd.followUpNeeded ?? false } });
        }
      }

      await tx.auditLog.create({
        data: {
          userId: params.userId,
          action: 'HOUSEHOLD_VISIT_CREATED',
          entity: 'HouseholdVisit',
          entityId: visit.id,
          metadata: { householdId: params.householdId },
        },
      });

      return visit;
    });
  }

  async nextFollowUps(userId: string, limit = 20) {
    const now = new Date();
    const items = await this.prisma.householdVisit.findMany({
      where: {
        workerId: userId,
        nextFollowUpAt: { not: null, lte: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000) },
      },
      orderBy: { nextFollowUpAt: 'asc' },
      take: limit,
      include: { household: { include: { ward: true, slumCluster: true } } },
    });
    return items;
  }
}

