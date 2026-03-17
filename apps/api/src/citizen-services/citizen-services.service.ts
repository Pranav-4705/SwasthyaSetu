import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class CitizenServicesService {
  constructor(private readonly prisma: PrismaService) {}

  async history(params: { phone?: string; citizenId?: string; limit: number }) {
    const limit = Math.min(50, Math.max(5, params.limit));
    const phone = params.phone?.trim();
    const citizenId = params.citizenId?.trim();

    const citizenWhere: Prisma.CitizenWhereInput = {
      ...(citizenId ? { id: citizenId } : {}),
      ...(phone ? { phone } : {}),
    };

    const citizen = citizenId || phone ? await this.prisma.citizen.findFirst({ where: citizenWhere }) : null;
    const resolvedCitizenId = citizen?.id ?? (citizenId || undefined);

    const [appointments, telemedicine, reminders, emergencies] = await this.prisma.$transaction([
      this.prisma.appointment.findMany({
        where: resolvedCitizenId ? { citizenId: resolvedCitizenId } : {},
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: { facility: true, citizen: true },
      }),
      this.prisma.telemedicineRequest.findMany({
        where: resolvedCitizenId ? { citizenId: resolvedCitizenId } : {},
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: { facility: true, citizen: true },
      }),
      this.prisma.vaccinationReminderRegistration.findMany({
        where: resolvedCitizenId ? { citizenId: resolvedCitizenId } : phone ? { phone } : {},
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: { ward: { include: { zone: true } }, citizen: true },
      }),
      this.prisma.emergencyRequest.findMany({
        where: phone ? { phone } : {},
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: { ward: { include: { zone: true } } },
      }),
    ]);

    return { citizen: citizen ? { id: citizen.id, fullName: citizen.fullName, phone: citizen.phone } : null, appointments, telemedicine, reminders, emergencies };
  }

  async facilityFinder(params: { q?: string; wardId?: string; zoneId?: string; lat?: number; lng?: number }) {
    const q = params.q?.trim();
    const where: Prisma.HealthFacilityWhereInput = {
      ...(params.wardId ? { wardId: params.wardId } : {}),
      ...(params.zoneId ? { ward: { zoneId: params.zoneId } } : {}),
      ...(q
        ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { address: { contains: q, mode: 'insensitive' } }] }
        : {}),
    };
    const facilities = await this.prisma.healthFacility.findMany({
      where,
      include: { ward: { include: { zone: true } } },
      orderBy: { name: 'asc' },
      take: 50,
    });

    // If lat/lng provided, sort by approximate distance
    if (typeof params.lat === 'number' && typeof params.lng === 'number') {
      const lat = params.lat;
      const lng = params.lng;
      facilities.sort((a, b) => {
        const da =
          a.latitude == null || a.longitude == null
            ? Number.POSITIVE_INFINITY
            : (a.latitude - lat) ** 2 + (a.longitude - lng) ** 2;
        const db =
          b.latitude == null || b.longitude == null
            ? Number.POSITIVE_INFINITY
            : (b.latitude - lat) ** 2 + (b.longitude - lng) ** 2;
        return da - db;
      });
    }

    return facilities;
  }

  async registerVaccinationReminder(params: { phone: string; wardId?: string; language?: string; citizenId?: string }) {
    const reg = await this.prisma.vaccinationReminderRegistration.create({
      data: {
        phone: params.phone,
        wardId: params.wardId,
        language: params.language ?? 'en',
        citizenId: params.citizenId,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        action: 'VACCINATION_REMINDER_REGISTERED',
        entity: 'VaccinationReminderRegistration',
        entityId: reg.id,
        metadata: { phone: params.phone, wardId: params.wardId, language: reg.language },
      },
    });
    return reg;
  }

  async appointmentRequest(params: { citizenId?: string; name?: string; phone?: string; facilityId?: string; reason: string; preferredDate?: Date }) {
    let citizenId = params.citizenId;
    if (!citizenId && params.name) {
      // Minimal citizen creation for citizen-facing flow (MVP)
      const household = await this.prisma.household.findFirst();
      if (!household) throw new NotFoundException({ code: 'NO_HOUSEHOLDS', message: 'Seed data missing households' });
      const citizen = await this.prisma.citizen.create({
        data: {
          householdId: household.id,
          fullName: params.name,
          sex: 'OTHER',
          dateOfBirth: new Date('1990-01-01'),
          phone: params.phone,
        },
      });
      citizenId = citizen.id;
    }

    const appt = await this.prisma.appointment.create({
      data: {
        citizenId,
        facilityId: params.facilityId,
        reason: params.reason,
        preferredDate: params.preferredDate,
      },
    });
    return appt;
  }

  async telemedicineRequest(params: { citizenId: string; facilityId?: string; symptoms: string }) {
    const tele = await this.prisma.telemedicineRequest.create({
      data: { citizenId: params.citizenId, facilityId: params.facilityId, symptoms: params.symptoms },
    });
    return tele;
  }

  async emergencyRequest(params: { name: string; phone: string; locationText: string; details?: string; wardId?: string; latitude?: number; longitude?: number }) {
    const er = await this.prisma.emergencyRequest.create({
      data: {
        name: params.name,
        phone: params.phone,
        locationText: params.locationText,
        details: params.details,
        wardId: params.wardId,
        latitude: params.latitude,
        longitude: params.longitude,
      },
    });
    await this.prisma.auditLog.create({
      data: { action: 'EMERGENCY_REQUEST_CREATED', entity: 'EmergencyRequest', entityId: er.id, metadata: { wardId: params.wardId } },
    });
    return er;
  }
}

