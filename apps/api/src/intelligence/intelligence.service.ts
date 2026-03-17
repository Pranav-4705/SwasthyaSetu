import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiClient } from './clients/ai.client';
import { CacheService } from './services/cache.service';

type Scope = { scope: 'CITY' | 'ZONE' | 'WARD' | 'SLUM_CLUSTER'; scopeId?: string | null };

function toIsoDay(d: Date) {
  return d.toISOString().slice(0, 10);
}

@Injectable()
export class IntelligenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiClient,
    private readonly cache: CacheService,
  ) {}

  private async getScopeWhere(scope: Scope) {
    if (scope.scope === 'WARD' && scope.scopeId) return { wardId: scope.scopeId };
    if (scope.scope === 'ZONE' && scope.scopeId) return { ward: { zoneId: scope.scopeId } };
    if (scope.scope === 'SLUM_CLUSTER' && scope.scopeId)
      return { citizen: { household: { slumClusterId: scope.scopeId } } };
    return {};
  }

  async outbreakEarlyWarning(params: Scope & { windowDays: number; baselineDays: number }) {
    const cacheKey = `intel:outbreak:${params.scope}:${params.scopeId ?? 'all'}:${params.windowDays}:${params.baselineDays}`;
    const cached = await this.cache.getJson<any>(cacheKey);
    if (cached) return { ...cached, cached: true };

    const now = new Date();
    const windowStart = new Date(now.getTime() - params.windowDays * 24 * 60 * 60 * 1000);
    const baselineStart = new Date(now.getTime() - params.baselineDays * 24 * 60 * 60 * 1000);

    // Disease cases in window/baseline
    const diseaseWhereWindow: any =
      params.scope === 'WARD' && params.scopeId
        ? { wardId: params.scopeId, reportedAt: { gte: windowStart } }
        : params.scope === 'ZONE' && params.scopeId
          ? { ward: { zoneId: params.scopeId }, reportedAt: { gte: windowStart } }
          : { reportedAt: { gte: windowStart } };

    const diseaseWhereBaseline: any =
      params.scope === 'WARD' && params.scopeId
        ? { wardId: params.scopeId, reportedAt: { gte: baselineStart } }
        : params.scope === 'ZONE' && params.scopeId
          ? { ward: { zoneId: params.scopeId }, reportedAt: { gte: baselineStart } }
          : { reportedAt: { gte: baselineStart } };

    // For SLUM_CLUSTER, approximate using citizen household cluster filter
    if (params.scope === 'SLUM_CLUSTER' && params.scopeId) {
      diseaseWhereWindow.citizen = { household: { slumClusterId: params.scopeId } };
      diseaseWhereBaseline.citizen = { household: { slumClusterId: params.scopeId } };
    }

    const [diseaseWindow, diseaseBaseline] = await this.prisma.$transaction([
      this.prisma.diseaseCase.findMany({ where: diseaseWhereWindow, select: { category: true, diseaseName: true, symptoms: true } }),
      this.prisma.diseaseCase.findMany({ where: diseaseWhereBaseline, select: { category: true, diseaseName: true, symptoms: true } }),
    ]);

    const diseaseCountsWindow: Record<string, number> = {};
    const diseaseCountsBaseline: Record<string, number> = {};
    for (const d of diseaseWindow) diseaseCountsWindow[d.category] = (diseaseCountsWindow[d.category] ?? 0) + 1;
    for (const d of diseaseBaseline) diseaseCountsBaseline[d.category] = (diseaseCountsBaseline[d.category] ?? 0) + 1;

    // Symptom extraction (simple keyword-based, explainable)
    function symptomBucket(x: { diseaseName: string; symptoms: string | null }) {
      const s = `${x.diseaseName} ${x.symptoms ?? ''}`.toLowerCase();
      const out = { fever: 0, diarrhea: 0, respiratory: 0, vector_borne: 0 };
      if (s.includes('fever') || s.includes('febrile')) out.fever = 1;
      if (s.includes('diarr') || s.includes('gastro') || s.includes('dehydr')) out.diarrhea = 1;
      if (s.includes('cough') || s.includes('breath') || s.includes('resp')) out.respiratory = 1;
      if (s.includes('dengue') || s.includes('vector') || s.includes('mosquito')) out.vector_borne = 1;
      return out;
    }

    function sumSymptoms(items: Array<{ diseaseName: string; symptoms: string | null }>) {
      const acc = { fever: 0, diarrhea: 0, respiratory: 0, vector_borne: 0 };
      for (const it of items) {
        const b = symptomBucket(it);
        acc.fever += b.fever;
        acc.diarrhea += b.diarrhea;
        acc.respiratory += b.respiratory;
        acc.vector_borne += b.vector_borne;
      }
      return acc;
    }

    const symptomCountsWindow = sumSymptoms(diseaseWindow);
    const symptomCountsBaseline = sumSymptoms(diseaseBaseline);

    const ai = await this.ai.outbreakEarlyWarning({
      scope: params.scope,
      scope_id: params.scopeId ?? undefined,
      window_days: params.windowDays,
      baseline_days: params.baselineDays,
      symptom_counts_window: symptomCountsWindow,
      symptom_counts_baseline: symptomCountsBaseline,
      disease_counts_window: diseaseCountsWindow,
      disease_counts_baseline: diseaseCountsBaseline,
    });

    const result = ai ?? {
      risk_score_0_100: 0,
      band: 'LOW',
      confidence: 'LOW',
      reasons: ['AI service unavailable; showing fallback risk.'],
      signals: [],
      admin_suggestions: [],
      fallback: true,
    };

    await this.cache.setJson(cacheKey, result, 60); // 1 minute cache
    return { ...result, cached: false };
  }

  async prioritizeBeneficiaries(params: Scope & { limit: number }) {
    const cacheKey = `intel:benef:${params.scope}:${params.scopeId ?? 'all'}:${params.limit}`;
    const cached = await this.cache.getJson<any>(cacheKey);
    if (cached) return { ...cached, cached: true };

    // Pull citizens with relevant flags via joins
    const whereCitizen: any =
      params.scope === 'WARD' && params.scopeId
        ? { household: { wardId: params.scopeId } }
        : params.scope === 'ZONE' && params.scopeId
          ? { household: { zoneId: params.scopeId } }
          : params.scope === 'SLUM_CLUSTER' && params.scopeId
            ? { household: { slumClusterId: params.scopeId } }
            : {};

    const citizens = await this.prisma.citizen.findMany({
      where: whereCitizen,
      take: Math.min(500, Math.max(50, params.limit * 5)),
      orderBy: { updatedAt: 'desc' },
      include: {
        household: { include: { slumCluster: true, ward: true } },
        pregnancies: { orderBy: { updatedAt: 'desc' }, take: 1 },
        childRecords: { orderBy: { updatedAt: 'desc' }, take: 1 },
        adolescentRecords: { orderBy: { updatedAt: 'desc' }, take: 1 },
        elderlyRecords: { orderBy: { updatedAt: 'desc' }, take: 1 },
        immunizations: { orderBy: { updatedAt: 'desc' }, take: 10 },
        nutritionRecords: { orderBy: { recordedAt: 'desc' }, take: 1 },
      },
    });

    function age(dob: Date) {
      return Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
    }

    function isUnderImmunized(imms: any[]) {
      // Hackathon-realistic heuristic: if no givenAt in last 2 immunizations => likely due
      if (!imms.length) return true;
      const lastGiven = imms.filter((i) => i.givenAt).length;
      return lastGiven < Math.min(2, imms.length);
    }

    const profiles = citizens.map((c) => {
      const a = age(c.dateOfBirth);
      const preg = c.pregnancies?.[0];
      const child = c.childRecords?.[0];
      const adol = c.adolescentRecords?.[0];
      const eld = c.elderlyRecords?.[0];
      const underImmun = a <= 5 ? isUnderImmunized(c.immunizations ?? []) : false;
      const maln = a <= 5 ? Boolean(child?.stuntingRisk || child?.wastingRisk) : false;
      return {
        citizen_id: c.id,
        ward_id: c.household.wardId,
        age: a,
        is_pregnant: Boolean(preg),
        pregnancy_high_risk: Boolean(preg?.isHighRisk),
        child_undernutrition_risk: maln,
        under_immunized: underImmun,
        adolescent_anemia_risk: Boolean(adol?.anemiaRisk),
        elderly_ncd_risk: Boolean(eld?.ncdRisk),
        elderly_followup_needed: Boolean(eld?.followUpNeeded),
        household_is_high_density_slum: Boolean(c.household.slumCluster?.isHighDensity),
        full_name: c.fullName,
        household_code: c.household.householdCode,
        ward_name: c.household.ward.name,
      };
    });

    const ai = await this.ai.prioritizeBeneficiaries({ profiles: profiles.map((p) => ({ ...p })) });
    const items = (ai?.items ?? []).slice(0, params.limit).map((x: any) => {
      const meta = profiles.find((p) => p.citizen_id === x.citizen_id);
      return { ...x, citizen: meta ?? null };
    });

    const result = { items, cached: false };
    await this.cache.setJson(cacheKey, result, 120);
    return result;
  }

  async riskHeatmap(params: Scope) {
    const cacheKey = `intel:heat:${params.scope}:${params.scopeId ?? 'all'}`;
    const cached = await this.cache.getJson<any>(cacheKey);
    if (cached) return { ...cached, cached: true };

    // Ward-level heatmap (map-ready): include ward polygon later; for MVP return ward + risk score.
    const wards = await this.prisma.ward.findMany({
      where: params.scope === 'ZONE' && params.scopeId ? { zoneId: params.scopeId } : {},
      include: { zone: true, slumClusters: true },
      orderBy: { name: 'asc' },
    });

    const last14 = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const cases = await this.prisma.diseaseCase.findMany({
      where: { reportedAt: { gte: last14 } },
      select: { wardId: true, category: true, severity: true },
    });
    const byWard: Record<string, { comm: number; ncd: number; high: number }> = {};
    for (const c of cases) {
      byWard[c.wardId] = byWard[c.wardId] ?? { comm: 0, ncd: 0, high: 0 };
      if (c.category === 'COMMUNICABLE') byWard[c.wardId].comm += 1;
      if (c.category === 'NCD') byWard[c.wardId].ncd += 1;
      if (c.severity === 'HIGH' || c.severity === 'CRITICAL') byWard[c.wardId].high += 1;
    }

    const items = wards.map((w) => {
      const x = byWard[w.id] ?? { comm: 0, ncd: 0, high: 0 };
      // explainable composite score, avoid fake precision
      const score = Math.min(100, x.comm * 12 + x.high * 18 + x.ncd * 6);
      const band = score >= 70 ? 'HIGH' : score >= 40 ? 'MODERATE' : 'LOW';
      return {
        scope: 'WARD',
        id: w.id,
        code: w.code,
        name: w.name,
        zone: { id: w.zone.id, name: w.zone.name, code: w.zone.code },
        risk_score_0_100: score,
        band,
        why: [
          `Communicable cases (14d): ${x.comm}`,
          `High severity flags (14d): ${x.high}`,
          `NCD follow-ups (proxy): ${x.ncd}`,
        ],
      };
    });

    const result = { generatedAt: new Date().toISOString(), items, legend: { LOW: [0, 39], MODERATE: [40, 69], HIGH: [70, 100] } };
    await this.cache.setJson(cacheKey, result, 120);
    return { ...result, cached: false };
  }

  async forecasting(params: Scope & { series: 'COMMUNICABLE' | 'NCD'; horizonDays: 7 | 14 }) {
    const cacheKey = `intel:fc:${params.scope}:${params.scopeId ?? 'all'}:${params.series}:${params.horizonDays}`;
    const cached = await this.cache.getJson<any>(cacheKey);
    if (cached) return { ...cached, cached: true };

    const days = 30;
    const start = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const where: any =
      params.scope === 'WARD' && params.scopeId
        ? { wardId: params.scopeId }
        : params.scope === 'ZONE' && params.scopeId
          ? { ward: { zoneId: params.scopeId } }
          : {};
    if (params.scope === 'SLUM_CLUSTER' && params.scopeId) where.citizen = { household: { slumClusterId: params.scopeId } };

    const cases = await this.prisma.diseaseCase.findMany({
      where: { ...where, category: params.series as any, reportedAt: { gte: start } },
      select: { reportedAt: true },
    });

    const dayCounts: Record<string, number> = {};
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      dayCounts[toIsoDay(d)] = 0;
    }
    for (const c of cases) {
      const k = toIsoDay(c.reportedAt);
      if (k in dayCounts) dayCounts[k] += 1;
    }

    const history = Object.keys(dayCounts)
      .sort()
      .map((k) => dayCounts[k]);

    const ai = await this.ai.forecast({ horizon_days: params.horizonDays, history });
    const result =
      ai ??
      ({
        horizon_days: params.horizonDays,
        method: 'unavailable',
        points: [],
        notes: ['AI service unavailable; forecasting disabled.'],
        fallback: true,
      } as any);

    await this.cache.setJson(cacheKey, { historyDays: Object.keys(dayCounts).sort(), history, forecast: result }, 120);
    return { historyDays: Object.keys(dayCounts).sort(), history, forecast: result, cached: false };
  }

  async actionCards(params: Scope) {
    const outbreak = await this.outbreakEarlyWarning({ ...params, windowDays: 7, baselineDays: 28 });
    const beneficiaries = await this.prioritizeBeneficiaries({ ...params, limit: 30 });
    const lowStock = await this.prisma.facilityInventoryItem.findMany({
      where: { type: { in: ['VACCINE', 'MEDICINE'] }, quantity: { lte: this.prisma.facilityInventoryItem.fields.reorderLevel } as any },
      take: 20,
    }).catch(() => []);

    const lowStockFlags = (lowStock ?? []).map((x: any) => ({
      type: x.type === 'VACCINE' ? 'VACCINE_LOW_STOCK' : 'MEDICINE_LOW_STOCK',
      item: x.name,
      quantity: x.quantity,
      reorderLevel: x.reorderLevel,
      facilityId: x.facilityId,
    }));

    const ai = await this.ai.actionCards({
      outbreak,
      top_wards: [],
      top_beneficiaries: beneficiaries.items,
      low_stock_flags: lowStockFlags,
    });
    return ai ?? { cards: [] };
  }
}

