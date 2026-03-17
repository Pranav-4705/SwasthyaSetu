import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

type Scope = { zoneId?: string; wardId?: string };

function dobAge(dob: Date) {
  return Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  private citizenScopeWhere(scope: Scope) {
    if (scope.wardId) return { household: { wardId: scope.wardId } };
    if (scope.zoneId) return { household: { zoneId: scope.zoneId } };
    return {};
  }

  async zoneWiseIndicators() {
    const zones = await this.prisma.zone.findMany({ orderBy: { name: 'asc' } });
    const wards = await this.prisma.ward.findMany({ select: { id: true, zoneId: true } });
    const wardIdsByZone = wards.reduce<Record<string, string[]>>((acc, w) => {
      (acc[w.zoneId] = acc[w.zoneId] ?? []).push(w.id);
      return acc;
    }, {});

    const last30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const items = await Promise.all(
      zones.map(async (z) => {
        const wardIds = wardIdsByZone[z.id] ?? [];
        const citizenWhere = wardIds.length ? { household: { wardId: { in: wardIds } } } : {};
        const [citizens, highRiskPreg, childRisk, immunGiven30, nutritionChecks30, comm30, ncd30, elderlyFollowups] =
          await this.prisma.$transaction([
            this.prisma.citizen.findMany({ where: citizenWhere, select: { dateOfBirth: true } }),
            this.prisma.pregnancy.count({ where: { isHighRisk: true, citizen: citizenWhere } }),
            this.prisma.childRecord.count({ where: { OR: [{ stuntingRisk: true }, { wastingRisk: true }], citizen: citizenWhere } }),
            this.prisma.immunization.count({ where: { givenAt: { gte: last30 }, citizen: citizenWhere } }),
            this.prisma.nutritionRecord.count({ where: { recordedAt: { gte: last30 }, citizen: citizenWhere } }),
            this.prisma.diseaseCase.count({ where: { reportedAt: { gte: last30 }, category: 'COMMUNICABLE', ward: { zoneId: z.id } } }),
            this.prisma.diseaseCase.count({ where: { reportedAt: { gte: last30 }, category: 'NCD', ward: { zoneId: z.id } } }),
            this.prisma.elderlyRecord.count({ where: { followUpNeeded: true, citizen: citizenWhere } }),
          ]);

        const ageBuckets = citizens.reduce(
          (acc, c) => {
            const a = dobAge(c.dateOfBirth);
            if (a <= 5) acc.child += 1;
            else if (a <= 19) acc.adolescent += 1;
            else if (a >= 60) acc.elderly += 1;
            else acc.adult += 1;
            return acc;
          },
          { child: 0, adolescent: 0, adult: 0, elderly: 0 },
        );

        return {
          zoneId: z.id,
          zoneCode: z.code,
          zoneName: z.name,
          populationProxy: citizens.length,
          ageBuckets,
          maternal: { highRiskPregnancies: highRiskPreg },
          child: { undernutritionRisk: childRisk },
          immunization: { givenLast30Days: immunGiven30 },
          nutrition: { checksLast30Days: nutritionChecks30 },
          diseases: { communicableLast30Days: comm30, ncdLast30Days: ncd30 },
          elderly: { followUpsDue: elderlyFollowups },
        };
      }),
    );

    return { items };
  }

  async wardWiseIndicators(params: { zoneId?: string }) {
    const wards = await this.prisma.ward.findMany({
      where: params.zoneId ? { zoneId: params.zoneId } : {},
      include: { zone: true },
      orderBy: [{ zone: { name: 'asc' } }, { name: 'asc' }],
    });

    const last30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const items = await Promise.all(
      wards.map(async (w) => {
        const citizenWhere = { household: { wardId: w.id } };
        const [citizenCount, highRiskPreg, childRisk, underImm, comm30, ncd30, elderlyFollowups] =
          await this.prisma.$transaction([
            this.prisma.citizen.count({ where: citizenWhere }),
            this.prisma.pregnancy.count({ where: { isHighRisk: true, citizen: citizenWhere } }),
            this.prisma.childRecord.count({ where: { OR: [{ stuntingRisk: true }, { wastingRisk: true }], citizen: citizenWhere } }),
            // heuristic: immunizations due = children with fewer than 2 given records
            this.prisma.citizen.count({
              where: {
                ...citizenWhere,
                dateOfBirth: { gte: new Date(Date.now() - 5 * 365.25 * 24 * 60 * 60 * 1000) },
                immunizations: { none: { givenAt: { not: null } } },
              },
            }),
            this.prisma.diseaseCase.count({ where: { wardId: w.id, category: 'COMMUNICABLE', reportedAt: { gte: last30 } } }),
            this.prisma.diseaseCase.count({ where: { wardId: w.id, category: 'NCD', reportedAt: { gte: last30 } } }),
            this.prisma.elderlyRecord.count({ where: { followUpNeeded: true, citizen: citizenWhere } }),
          ]);

        return {
          wardId: w.id,
          wardCode: w.code,
          wardName: w.name,
          zone: { id: w.zone.id, name: w.zone.name, code: w.zone.code },
          citizenCount,
          maternalHighRisk: highRiskPreg,
          childUndernutritionRisk: childRisk,
          underImmunizedProxy: underImm,
          communicable30d: comm30,
          ncd30d: ncd30,
          elderlyFollowUpsDue: elderlyFollowups,
        };
      }),
    );

    return { items };
  }

  async vulnerableLists(params: Scope & { limit: number }) {
    const limit = Math.min(100, Math.max(10, params.limit));
    const citizenWhere = this.citizenScopeWhere(params);

    const now = new Date();
    const dueImmunization = await this.prisma.immunization.findMany({
      where: {
        dueDate: { lte: now },
        givenAt: null,
        citizen: citizenWhere,
      },
      include: { citizen: { include: { household: { include: { ward: { include: { zone: true } } } } } } },
      orderBy: [{ dueDate: 'asc' }],
      take: limit,
    });

    const pregnancies = await this.prisma.pregnancy.findMany({
      where: { citizen: citizenWhere },
      include: { citizen: { include: { household: { include: { ward: { include: { zone: true } } } } } } },
      orderBy: [{ updatedAt: 'asc' }],
      take: limit,
    });

    const nutrition = await this.prisma.nutritionRecord.findMany({
      where: { citizen: citizenWhere },
      include: { citizen: { include: { household: { include: { ward: { include: { zone: true } } } } } } },
      orderBy: [{ recordedAt: 'desc' }],
      take: limit * 2,
    });

    const elderly = await this.prisma.elderlyRecord.findMany({
      where: { OR: [{ fallRisk: true }, { ncdRisk: true }, { followUpNeeded: true }], citizen: citizenWhere },
      include: { citizen: { include: { household: { include: { ward: { include: { zone: true } } } } } } },
      orderBy: [{ updatedAt: 'desc' }],
      take: limit,
    });

    const pregnantMissing = pregnancies
      .map((p) => {
        const daysSinceUpdate = Math.floor((now.getTime() - p.updatedAt.getTime()) / (24 * 60 * 60 * 1000));
        const missingAnc = Math.max(0, 4 - (p.ancVisits ?? 0));
        const score = Math.min(100, (p.isHighRisk ? 55 : 35) + missingAnc * 8 + Math.min(20, Math.floor(daysSinceUpdate / 7) * 4));
        return {
          citizenId: p.citizenId,
          name: p.citizen.fullName,
          ward: p.citizen.household.ward.name,
          zone: p.citizen.household.ward.zone.name,
          priorityScore0to100: score,
          reasons: [
            p.isHighRisk ? 'High-risk pregnancy' : 'Pregnancy registered',
            `ANC visits: ${p.ancVisits ?? 0}/4`,
            daysSinceUpdate >= 21 ? `No update in ${daysSinceUpdate} days` : null,
          ].filter(Boolean),
          lastUpdatedAt: p.updatedAt,
        };
      })
      .sort((a, b) => b.priorityScore0to100 - a.priorityScore0to100)
      .slice(0, limit);

    const underImmunized = dueImmunization
      .map((i) => ({
        citizenId: i.citizenId,
        name: i.citizen.fullName,
        ward: i.citizen.household.ward.name,
        zone: i.citizen.household.ward.zone.name,
        priorityScore0to100: 70,
        reasons: [`Due: ${i.vaccineName}${i.doseNumber ? ` dose ${i.doseNumber}` : ''}`, `Due date: ${i.dueDate?.toISOString().slice(0, 10)}`],
        dueDate: i.dueDate,
      }))
      .slice(0, limit);

    const malnourished = nutrition
      .filter((n) => (n.muacMm ?? 999) < 125 || (n.notes ?? '').toLowerCase().includes('undernutrition'))
      .map((n) => {
        const muac = n.muacMm ?? 0;
        const band = muac && muac < 115 ? 'SAM' : muac && muac < 125 ? 'MAM' : 'AT_RISK';
        const score = band === 'SAM' ? 95 : band === 'MAM' ? 78 : 62;
        return {
          citizenId: n.citizenId,
          name: n.citizen.fullName,
          ward: n.citizen.household.ward.name,
          zone: n.citizen.household.ward.zone.name,
          priorityScore0to100: score,
          reasons: [`MUAC: ${muac} mm`, band === 'SAM' ? 'Severe acute malnutrition risk' : band === 'MAM' ? 'Moderate acute malnutrition risk' : 'Nutrition follow-up needed'],
          recordedAt: n.recordedAt,
        };
      })
      .sort((a, b) => b.priorityScore0to100 - a.priorityScore0to100)
      .slice(0, limit);

    const elderlyHighRisk = elderly
      .map((e) => {
        const score = Math.min(100, (e.ncdRisk ? 45 : 20) + (e.fallRisk ? 35 : 0) + (e.followUpNeeded ? 25 : 0));
        return {
          citizenId: e.citizenId,
          name: e.citizen.fullName,
          ward: e.citizen.household.ward.name,
          zone: e.citizen.household.ward.zone.name,
          priorityScore0to100: score,
          reasons: [e.fallRisk ? 'Fall risk' : null, e.ncdRisk ? 'NCD risk' : null, e.followUpNeeded ? 'Follow-up due' : null].filter(Boolean),
          lastUpdatedAt: e.updatedAt,
        };
      })
      .sort((a, b) => b.priorityScore0to100 - a.priorityScore0to100)
      .slice(0, limit);

    return {
      scope: { zoneId: params.zoneId ?? null, wardId: params.wardId ?? null },
      lists: {
        pregnantMissingCheckups: pregnantMissing,
        childrenMissingImmunization: underImmunized,
        malnourishedChildren: malnourished,
        elderlyHighRisk: elderlyHighRisk,
      },
    };
  }
}

