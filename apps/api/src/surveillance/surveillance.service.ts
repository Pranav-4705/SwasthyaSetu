import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

function isoDay(d: Date) {
  return d.toISOString().slice(0, 10);
}

@Injectable()
export class SurveillanceService {
  constructor(private readonly prisma: PrismaService) {}

  async symptomTrends(params: { wardId?: string; zoneId?: string; days: number }) {
    const days = Math.min(90, Math.max(7, params.days));
    const start = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const where: any = {
      reportedAt: { gte: start },
      ...(params.wardId ? { wardId: params.wardId } : {}),
      ...(params.zoneId ? { ward: { zoneId: params.zoneId } } : {}),
    };

    const cases = await this.prisma.diseaseCase.findMany({
      where,
      select: { reportedAt: true, diseaseName: true, symptoms: true },
      orderBy: { reportedAt: 'asc' },
    });

    const buckets: Record<string, { fever: number; diarrhea: number; respiratory: number; vector_borne: number; total: number }> = {};
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      buckets[isoDay(d)] = { fever: 0, diarrhea: 0, respiratory: 0, vector_borne: 0, total: 0 };
    }

    function flags(x: { diseaseName: string; symptoms: string | null }) {
      const s = `${x.diseaseName} ${x.symptoms ?? ''}`.toLowerCase();
      return {
        fever: s.includes('fever') || s.includes('febrile'),
        diarrhea: s.includes('diarr') || s.includes('gastro') || s.includes('dehydr'),
        respiratory: s.includes('cough') || s.includes('breath') || s.includes('resp'),
        vector_borne: s.includes('dengue') || s.includes('vector') || s.includes('mosquito'),
      };
    }

    for (const c of cases) {
      const k = isoDay(c.reportedAt);
      if (!(k in buckets)) continue;
      const f = flags(c);
      buckets[k].total += 1;
      if (f.fever) buckets[k].fever += 1;
      if (f.diarrhea) buckets[k].diarrhea += 1;
      if (f.respiratory) buckets[k].respiratory += 1;
      if (f.vector_borne) buckets[k].vector_borne += 1;
    }

    const series = Object.keys(buckets)
      .sort()
      .map((day) => ({ day, ...buckets[day] }));

    return { days, series };
  }

  async wardMonitoring(params: { zoneId?: string; days: number }) {
    const days = Math.min(90, Math.max(7, params.days));
    const start = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const wards = await this.prisma.ward.findMany({
      where: params.zoneId ? { zoneId: params.zoneId } : {},
      include: { zone: true },
      orderBy: [{ zone: { name: 'asc' } }, { name: 'asc' }],
    });

    const cases = await this.prisma.diseaseCase.findMany({
      where: { reportedAt: { gte: start }, ...(params.zoneId ? { ward: { zoneId: params.zoneId } } : {}) },
      select: { wardId: true, category: true, severity: true, diseaseName: true, symptoms: true },
    });

    const byWard: Record<string, { comm: number; ncd: number; high: number; fever: number; diarrhea: number; resp: number }> = {};
    function flags(x: { diseaseName: string; symptoms: string | null }) {
      const s = `${x.diseaseName} ${x.symptoms ?? ''}`.toLowerCase();
      return {
        fever: s.includes('fever') || s.includes('febrile'),
        diarrhea: s.includes('diarr') || s.includes('gastro') || s.includes('dehydr'),
        resp: s.includes('cough') || s.includes('breath') || s.includes('resp'),
      };
    }

    for (const c of cases) {
      const x = (byWard[c.wardId] = byWard[c.wardId] ?? { comm: 0, ncd: 0, high: 0, fever: 0, diarrhea: 0, resp: 0 });
      if (c.category === 'COMMUNICABLE') x.comm += 1;
      if (c.category === 'NCD') x.ncd += 1;
      if (c.severity === 'HIGH' || c.severity === 'CRITICAL') x.high += 1;
      const f = flags(c);
      if (f.fever) x.fever += 1;
      if (f.diarrhea) x.diarrhea += 1;
      if (f.resp) x.resp += 1;
    }

    const items = wards.map((w) => {
      const x = byWard[w.id] ?? { comm: 0, ncd: 0, high: 0, fever: 0, diarrhea: 0, resp: 0 };
      const risk = Math.min(100, x.comm * 12 + x.high * 18 + x.fever * 4 + x.diarrhea * 5);
      const band = risk >= 70 ? 'HIGH' : risk >= 40 ? 'MODERATE' : 'LOW';
      return {
        wardId: w.id,
        wardCode: w.code,
        wardName: w.name,
        zone: { id: w.zone.id, name: w.zone.name },
        metrics: { communicable: x.comm, ncd: x.ncd, highSeverity: x.high, fever: x.fever, diarrhea: x.diarrhea, respiratory: x.resp },
        risk_score_0_100: risk,
        band,
      };
    });

    items.sort((a, b) => b.risk_score_0_100 - a.risk_score_0_100);
    return { days, items };
  }
}

