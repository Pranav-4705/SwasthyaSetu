import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class GeoService {
  constructor(private readonly prisma: PrismaService) {}

  async listZones() {
    return await this.prisma.zone.findMany({ orderBy: { name: 'asc' } });
  }

  async listWards(params: { zoneId?: string; q?: string }) {
    const q = params.q?.trim();
    return await this.prisma.ward.findMany({
      where: {
        zoneId: params.zoneId,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { code: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ zone: { name: 'asc' } }, { name: 'asc' }],
      include: { zone: true },
    });
  }

  async listSlumClusters(params: { wardId?: string; q?: string }) {
    const q = params.q?.trim();
    return await this.prisma.slumCluster.findMany({
      where: {
        wardId: params.wardId,
        ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
      },
      orderBy: { name: 'asc' },
      include: { ward: { include: { zone: true } } },
    });
  }
}

