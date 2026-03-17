import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IntelligenceService } from '../intelligence/intelligence.service';

@Injectable()
export class InterventionQueueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly intel: IntelligenceService,
  ) {}

  async queue(params: { zoneId?: string; wardId?: string }) {
    const scope = params.wardId ? ('WARD' as const) : params.zoneId ? ('ZONE' as const) : ('CITY' as const);
    const scopeId = params.wardId ?? params.zoneId ?? undefined;

    const outbreak = await this.intel.outbreakEarlyWarning({ scope, scopeId, windowDays: 7, baselineDays: 28 });
    const ben = await this.intel.prioritizeBeneficiaries({ scope, scopeId, limit: 30 });
    const actionCards = await this.intel.actionCards({ scope, scopeId });

    const lowStock = await this.prisma.facilityInventoryItem.findMany({
      where: {
        type: { in: ['VACCINE', 'MEDICINE'] },
        ...(params.wardId ? { facility: { wardId: params.wardId } } : {}),
        ...(params.zoneId ? { facility: { ward: { zoneId: params.zoneId } } } : {}),
      },
      include: { facility: { include: { ward: { include: { zone: true } } } } },
      take: 50,
    });
    const lowStockItems = lowStock
      .filter((x) => x.quantity <= x.reorderLevel)
      .slice(0, 10)
      .map((x) => ({
        problem: `${x.name} stock low`,
        location: `${x.facility.name}${x.facility.ward?.name ? ` · ${x.facility.ward.name}` : ''}`,
        affectedGroup: x.type === 'VACCINE' ? 'Children due for immunization' : 'General outpatient',
        suggestedAction: `Replenish to above reorder level (current: ${x.quantity} ${x.unit}, reorder ≤ ${x.reorderLevel})`,
        priority: x.type === 'VACCINE' ? 'HIGH' : 'MEDIUM',
      }));

    const immunizationFollowups = (ben.items as any[]).filter((b) => (b.reason_tags ?? []).includes('UNDER_IMMUNIZED'));
    const nutritionFollowups = (ben.items as any[]).filter((b) => (b.reason_tags ?? []).includes('CHILD_UNDERNUTRITION_RISK'));

    const queue = [
      outbreak.band === 'HIGH' || outbreak.band === 'CRITICAL'
        ? {
            priority: 'HIGH',
            problem: `Rising outbreak risk (${outbreak.band})`,
            location: scope === 'CITY' ? 'Solapur (city-wide)' : scope,
            affectedGroup: 'Households with fever/diarrhea/respiratory complaints',
            suggestedAction: outbreak.admin_suggestions?.[0] ?? 'Deploy targeted screening camp and verify line-list',
            why: outbreak.reasons ?? [],
          }
        : null,
      immunizationFollowups.length
        ? {
            priority: 'MEDIUM',
            problem: `${immunizationFollowups.length} children missing immunization (proxy)`,
            location: scope === 'CITY' ? 'Multiple wards' : scope,
            affectedGroup: 'Children under 5',
            suggestedAction: 'Assign ASHA follow-ups and schedule due-dose drive in hotspot wards',
            why: ['Under-immunization heuristic based on missing recent given doses'],
          }
        : null,
      nutritionFollowups.length
        ? {
            priority: 'MEDIUM',
            problem: `${nutritionFollowups.length} children flagged for undernutrition risk`,
            location: scope === 'CITY' ? 'Multiple wards' : scope,
            affectedGroup: 'Children under 5',
            suggestedAction: 'Nutrition counseling + weekly MUAC monitoring + POSHAN mapping',
            why: ['Stunting/wasting risk flags in seeded child records'],
          }
        : null,
      ...lowStockItems.map((x) => ({ ...x, why: [] })),
      ...(actionCards.cards ?? []).slice(0, 4).map((c: any) => ({
        priority: c.priority,
        problem: c.title,
        location: scope === 'CITY' ? 'Recommended actions' : scope,
        affectedGroup: 'Operational',
        suggestedAction: `Owner: ${c.suggested_owner} · Due in ${c.suggested_due_days} day(s)`,
        why: c.why ?? [],
        downloadPayload: c.download_payload ?? {},
      })),
    ].filter(Boolean);

    const priorityRank: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };
    (queue as any[]).sort((a, b) => (priorityRank[b.priority] ?? 0) - (priorityRank[a.priority] ?? 0));

    return { scope, scopeId: scopeId ?? null, items: queue };
  }
}

