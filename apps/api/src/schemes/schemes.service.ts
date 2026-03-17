import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SchemesService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const schemes = await this.prisma.governmentScheme.findMany({ orderBy: { name: 'asc' } });
    const beneficiaries = await this.prisma.beneficiary.findMany({ select: { schemeId: true, status: true } });

    const counts = beneficiaries.reduce<Record<string, { total: number; active: number }>>((acc, b) => {
      const x = (acc[b.schemeId] = acc[b.schemeId] ?? { total: 0, active: 0 });
      x.total += 1;
      if ((b.status ?? 'ACTIVE') === 'ACTIVE') x.active += 1;
      return acc;
    }, {});

    const items = schemes.map((s) => ({
      schemeId: s.id,
      code: s.code,
      name: s.name,
      description: s.description,
      enrolledTotal: counts[s.id]?.total ?? 0,
      enrolledActive: counts[s.id]?.active ?? 0,
    }));

    return { items };
  }

  async eligibleBeneficiaries(params: { schemeCode?: string; limit: number }) {
    const limit = Math.min(200, Math.max(10, params.limit));

    // “Realistic dummy eligibility” using seeded flags (explainable):
    // - JSY: pregnant
    // - POSHAN: child undernutrition risk
    // - PMJAY: elderly NCD risk or follow-up needed
    const schemeCode = params.schemeCode?.toUpperCase();

    if (schemeCode === 'JSY') {
      const preg = await this.prisma.pregnancy.findMany({
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: { citizen: { include: { household: { include: { ward: { include: { zone: true } } } } } } },
      });
      return {
        schemeCode,
        items: preg.map((p) => ({
          citizenId: p.citizenId,
          name: p.citizen.fullName,
          ward: p.citizen.household.ward.name,
          zone: p.citizen.household.ward.zone.name,
          why: [p.isHighRisk ? 'High-risk pregnancy flagged' : 'Pregnancy record present', `ANC visits: ${p.ancVisits}`],
        })),
      };
    }

    if (schemeCode === 'POSHAN') {
      const children = await this.prisma.childRecord.findMany({
        where: { OR: [{ stuntingRisk: true }, { wastingRisk: true }] },
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: { citizen: { include: { household: { include: { ward: { include: { zone: true } } } } } } },
      });
      return {
        schemeCode,
        items: children.map((c) => ({
          citizenId: c.citizenId,
          name: c.citizen.fullName,
          ward: c.citizen.household.ward.name,
          zone: c.citizen.household.ward.zone.name,
          why: [
            c.stuntingRisk ? 'Stunting risk flagged' : null,
            c.wastingRisk ? 'Wasting risk flagged' : null,
          ].filter(Boolean),
        })),
      };
    }

    // default PMJAY
    const elderly = await this.prisma.elderlyRecord.findMany({
      where: { OR: [{ ncdRisk: true }, { followUpNeeded: true }] },
      take: limit,
      orderBy: { updatedAt: 'desc' },
      include: { citizen: { include: { household: { include: { ward: { include: { zone: true } } } } } } },
    });
    return {
      schemeCode: schemeCode ?? 'PMJAY',
      items: elderly.map((e) => ({
        citizenId: e.citizenId,
        name: e.citizen.fullName,
        ward: e.citizen.household.ward.name,
        zone: e.citizen.household.ward.zone.name,
        why: [
          e.ncdRisk ? 'NCD risk flagged' : null,
          e.followUpNeeded ? 'Follow-up required' : null,
        ].filter(Boolean),
      })),
    };
  }
}

