import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class FacilitiesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(params: { q?: string; wardId?: string; zoneId?: string; page: number; pageSize: number }) {
    const q = params.q?.trim();
    const where: Prisma.HealthFacilityWhereInput = {
      ...(params.wardId ? { wardId: params.wardId } : {}),
      ...(params.zoneId ? { ward: { zoneId: params.zoneId } } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { address: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.healthFacility.count({ where }),
      this.prisma.healthFacility.findMany({
        where,
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
        orderBy: { name: 'asc' },
        include: { ward: { include: { zone: true } } },
      }),
    ]);

    // Add bed availability rollup
    const withBeds = await Promise.all(
      items.map(async (f) => {
        const grouped = await this.prisma.bed.groupBy({
          by: ['status'],
          _count: { _all: true },
          where: { facilityId: f.id },
        });
        const byStatus = Object.fromEntries(grouped.map((g) => [g.status, g._count._all]));
        return { ...f, beds: { available: byStatus.AVAILABLE ?? 0, occupied: byStatus.OCCUPIED ?? 0, maintenance: byStatus.MAINTENANCE ?? 0 } };
      }),
    );

    return { total, items: withBeds };
  }

  async bedsSummary(facilityId: string) {
    const facility = await this.prisma.healthFacility.findUnique({ where: { id: facilityId } });
    if (!facility) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Facility not found' });
    const grouped = await this.prisma.bed.groupBy({
      by: ['status'],
      _count: { _all: true },
      where: { facilityId },
    });
    return {
      facility,
      summary: grouped.map((g) => ({ status: g.status, count: g._count._all })),
    };
  }

  async inventory(params: { facilityId: string; type?: string }) {
    const facility = await this.prisma.healthFacility.findUnique({ where: { id: params.facilityId } });
    if (!facility) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Facility not found' });
    const items = await this.prisma.facilityInventoryItem.findMany({
      where: {
        facilityId: params.facilityId,
        ...(params.type ? { type: params.type as any } : {}),
      },
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });
    return { facility, items };
  }

  async lowStockAndMaintenance(params: { wardId?: string; zoneId?: string }) {
    const facilities = await this.prisma.healthFacility.findMany({
      where: {
        ...(params.wardId ? { wardId: params.wardId } : {}),
        ...(params.zoneId ? { ward: { zoneId: params.zoneId } } : {}),
      },
      include: { ward: { include: { zone: true } } },
      orderBy: { name: 'asc' },
    });

    const results = await Promise.all(
      facilities.map(async (f) => {
        const inventory = await this.prisma.facilityInventoryItem.findMany({
          where: { facilityId: f.id },
        });
        const lowStock = inventory.filter((i) => i.quantity <= i.reorderLevel && (i.type === 'MEDICINE' || i.type === 'VACCINE'));
        const maintenance = inventory.filter((i) => i.type === 'EQUIPMENT' && i.statusNote);
        const equipmentFailures = maintenance.filter((i) => (i.statusNote ?? '').toLowerCase().includes('fail') || (i.statusNote ?? '').toLowerCase().includes('broken'));

        const beds = await this.prisma.bed.groupBy({
          by: ['status'],
          _count: { _all: true },
          where: { facilityId: f.id },
        });
        const byStatus = Object.fromEntries(beds.map((b) => [b.status, b._count._all]));
        const available = byStatus.AVAILABLE ?? 0;
        const occupied = byStatus.OCCUPIED ?? 0;
        const maintenanceBeds = byStatus.MAINTENANCE ?? 0;
        const total = available + occupied + maintenanceBeds;
        const occupancyPct = total ? Math.round((occupied / total) * 100) : 0;
        const overload = total ? occupancyPct >= 85 : false;

        return { facility: f, lowStock, maintenance, bedUtilization: { total, available, occupied, maintenance: maintenanceBeds, occupancyPct }, overload };
      }),
    );

    return {
      items: results
        .map((r) => {
          const equipmentFailures = (r.maintenance ?? []).filter(
            (i: any) => (i.statusNote ?? '').toLowerCase().includes('fail') || (i.statusNote ?? '').toLowerCase().includes('broken'),
          );
          return { ...r, equipmentFailures };
        })
        .filter((r: any) => r.lowStock.length > 0 || r.maintenance.length > 0 || (r.equipmentFailures ?? []).length > 0 || r.overload),
    };
  }
}

