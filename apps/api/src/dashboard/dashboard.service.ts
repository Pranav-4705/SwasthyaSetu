import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

type Scope = { zoneId?: string; wardId?: string };

function scopeHouseholdWhere(scope: Scope): Prisma.HouseholdWhereInput {
  if (scope.wardId) return { wardId: scope.wardId };
  if (scope.zoneId) return { zoneId: scope.zoneId };
  return {};
}

function scopeCitizenWhere(scope: Scope): Prisma.CitizenWhereInput {
  const hh = scopeHouseholdWhere(scope);
  if (!scope.zoneId && !scope.wardId) return {};
  return { household: hh };
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(params: Scope & { from?: Date; to?: Date }) {
    const citizenWhere = scopeCitizenWhere(params);
    const householdWhere = scopeHouseholdWhere(params);

    const dateFilter = params.from || params.to ? { gte: params.from, lte: params.to } : undefined;

    const [
      households,
      citizens,
      highRiskPregnancies,
      undernutrition,
      elderlyFollowups,
      openAlerts,
      schemeCoverage,
      diseaseRecent,
    ] = await this.prisma.$transaction([
      this.prisma.household.count({ where: householdWhere }),
      this.prisma.citizen.count({ where: citizenWhere }),
      this.prisma.pregnancy.count({
        where: {
          isHighRisk: true,
          citizen: citizenWhere,
          ...(dateFilter ? { updatedAt: dateFilter } : {}),
        },
      }),
      this.prisma.childRecord.count({
        where: {
          OR: [{ stuntingRisk: true }, { wastingRisk: true }],
          citizen: citizenWhere,
        },
      }),
      this.prisma.elderlyRecord.count({
        where: {
          followUpNeeded: true,
          citizen: citizenWhere,
        },
      }),
      this.prisma.alert.findMany({
        where: {
          status: { in: ['OPEN', 'IN_PROGRESS'] },
          ...(params.wardId ? { wardId: params.wardId } : params.zoneId ? { zoneId: params.zoneId } : {}),
        },
        orderBy: [{ severity: 'desc' }, { updatedAt: 'desc' }],
        take: 10,
        include: { ward: true, zone: true },
      }),
      this.prisma.beneficiary.findMany({
        where: { ...(params.wardId || params.zoneId ? { citizen: citizenWhere } : {}) },
        select: { schemeId: true },
      }),
      this.prisma.diseaseCase.findMany({
        where: {
          ...(params.wardId ? { wardId: params.wardId } : params.zoneId ? { ward: { zoneId: params.zoneId } } : {}),
          ...(dateFilter
            ? { reportedAt: dateFilter }
            : { reportedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } }),
        },
        select: { category: true },
      }),
    ]);

    const schemes = await this.prisma.governmentScheme.findMany({ orderBy: { name: 'asc' } });
    const schemeCounts = schemeCoverage.reduce<Record<string, number>>((acc, b) => {
      acc[b.schemeId] = (acc[b.schemeId] ?? 0) + 1;
      return acc;
    }, {});
    const schemeCoverageItems = schemes.map((s) => ({
      schemeId: s.id,
      code: s.code,
      name: s.name,
      enrolled: schemeCounts[s.id] ?? 0,
    }));

    const diseaseSummaryMap = diseaseRecent.reduce<Record<string, number>>((acc, d) => {
      acc[d.category] = (acc[d.category] ?? 0) + 1;
      return acc;
    }, {});
    const diseaseSummary = Object.entries(diseaseSummaryMap).map(([category, count]) => ({ category, count }));

    // Trend charts (last 12 weeks)
    const weeks = Array.from({ length: 12 }).map((_, i) => {
      const end = new Date();
      end.setDate(end.getDate() - i * 7);
      const start = new Date(end);
      start.setDate(start.getDate() - 7);
      return { label: `${start.getDate()}/${start.getMonth() + 1}`, start, end };
    }).reverse();

    const wardDiseaseWhere: Prisma.DiseaseCaseWhereInput = {
      ...(params.wardId ? { wardId: params.wardId } : params.zoneId ? { ward: { zoneId: params.zoneId } } : {}),
    };

    const trend = await Promise.all(
      weeks.map(async (w) => {
        const [maternalHighRisk, childRisk, immunizationsGiven, nutritionFlags, comm, ncd, elderlyFollowup] =
          await this.prisma.$transaction([
            this.prisma.pregnancy.count({
              where: { isHighRisk: true, updatedAt: { gte: w.start, lt: w.end }, citizen: citizenWhere },
            }),
            this.prisma.childRecord.count({
              where: { OR: [{ stuntingRisk: true }, { wastingRisk: true }], updatedAt: { gte: w.start, lt: w.end }, citizen: citizenWhere },
            }),
            this.prisma.immunization.count({
              where: { givenAt: { gte: w.start, lt: w.end }, citizen: citizenWhere },
            }),
            this.prisma.nutritionRecord.count({
              where: { recordedAt: { gte: w.start, lt: w.end }, citizen: citizenWhere },
            }),
            this.prisma.diseaseCase.count({
              where: { ...wardDiseaseWhere, category: 'COMMUNICABLE', reportedAt: { gte: w.start, lt: w.end } },
            }),
            this.prisma.diseaseCase.count({
              where: { ...wardDiseaseWhere, category: 'NCD', reportedAt: { gte: w.start, lt: w.end } },
            }),
            this.prisma.elderlyRecord.count({
              where: { followUpNeeded: true, updatedAt: { gte: w.start, lt: w.end }, citizen: citizenWhere },
            }),
          ]);
        return {
          week: w.label,
          maternalHighRisk,
          childRisk,
          immunizationsGiven,
          nutritionChecks: nutritionFlags,
          communicable: comm,
          ncd,
          elderlyFollowup,
        };
      }),
    );

    const recommendations: Array<{ title: string; description: string; priority: 'HIGH' | 'MEDIUM' | 'LOW' }> = [];
    if (openAlerts.some((a) => a.severity === 'CRITICAL' || a.severity === 'HIGH')) {
      recommendations.push({
        title: 'Escalate high-severity alerts',
        description: 'Assign interventions to high-severity alerts and track closure within 48 hours.',
        priority: 'HIGH',
      });
    }
    if (highRiskPregnancies > 8) {
      recommendations.push({
        title: 'Maternal high-risk follow-ups',
        description: 'Ensure high-risk pregnancies have ANC scheduling and referral mapping to nearest facility.',
        priority: 'HIGH',
      });
    }
    if (undernutrition > 10) {
      recommendations.push({
        title: 'Nutrition outreach',
        description: 'Target MUAC low-risk households for POSHAN counseling and weekly follow-ups.',
        priority: 'MEDIUM',
      });
    }

    return {
      scope: { zoneId: params.zoneId ?? null, wardId: params.wardId ?? null },
      cards: {
        households,
        citizens,
        highRiskPregnancies,
        childUndernutritionRisk: undernutrition,
        elderlyFollowUps: elderlyFollowups,
        openAlerts: openAlerts.length,
      },
      diseaseSummary,
      outbreakAlerts: openAlerts,
      vulnerable: { highRiskPregnancies, undernutrition, elderlyFollowups },
      schemes: schemeCoverageItems,
      trend,
      recommendations,
    };
  }
}

