import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CitizenServicesService } from './citizen-services.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { z } from 'zod';

const ReminderSchema = z.object({
  phone: z.string().min(10).max(15),
  wardId: z.string().min(1).optional(),
  language: z.string().min(2).max(10).optional(),
  citizenId: z.string().min(1).optional(),
});

const AppointmentSchema = z.object({
  citizenId: z.string().min(1).optional(),
  name: z.string().min(2).optional(),
  phone: z.string().min(10).max(15).optional(),
  facilityId: z.string().min(1).optional(),
  reason: z.string().min(5),
  preferredDate: z.coerce.date().optional(),
});

const TelemedicineSchema = z.object({
  citizenId: z.string().min(1),
  facilityId: z.string().min(1).optional(),
  symptoms: z.string().min(5),
});

const EmergencySchema = z.object({
  name: z.string().min(2),
  phone: z.string().min(10).max(15),
  locationText: z.string().min(3),
  wardId: z.string().min(1).optional(),
  details: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});

@Controller('citizen')
export class CitizenServicesController {
  constructor(private readonly svc: CitizenServicesService) {}

  @Get('facilities')
  async facilities(
    @Query('q') q?: string,
    @Query('wardId') wardId?: string,
    @Query('zoneId') zoneId?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
  ) {
    return {
      items: await this.svc.facilityFinder({
        q,
        wardId,
        zoneId,
        lat: lat ? Number(lat) : undefined,
        lng: lng ? Number(lng) : undefined,
      }),
    };
  }

  @Post('vaccination-reminders')
  async vaccinationReminders(@Body(new ZodValidationPipe(ReminderSchema)) body: z.infer<typeof ReminderSchema>) {
    return { registration: await this.svc.registerVaccinationReminder(body) };
  }

  @Post('appointments')
  async appointment(@Body(new ZodValidationPipe(AppointmentSchema)) body: z.infer<typeof AppointmentSchema>) {
    return { appointment: await this.svc.appointmentRequest(body) };
  }

  @Post('telemedicine')
  async telemedicine(@Body(new ZodValidationPipe(TelemedicineSchema)) body: z.infer<typeof TelemedicineSchema>) {
    return { request: await this.svc.telemedicineRequest(body) };
  }

  @Post('emergency')
  async emergency(@Body(new ZodValidationPipe(EmergencySchema)) body: z.infer<typeof EmergencySchema>) {
    return { request: await this.svc.emergencyRequest(body) };
  }

  @Get('history')
  async history(@Query('phone') phone?: string, @Query('citizenId') citizenId?: string) {
    return await this.svc.history({ phone, citizenId, limit: 10 });
  }

  @Get('tips')
  async tips(@Query('lang') lang?: string) {
    const l = (lang ?? 'en').toLowerCase().startsWith('mr') ? 'mr' : 'en';
    const items =
      l === 'mr'
        ? [
            { title: 'हात स्वच्छ ठेवा', body: 'जेवणापूर्वी आणि शौचालयानंतर साबणाने हात धुवा.' },
            { title: 'डेंग्यू प्रतिबंध', body: 'घरातील पाणी साठवणीत मच्छर वाढू देऊ नका.' },
            { title: 'रक्तदाब तपासा', body: 'वय 40+ असल्यास नियमित BP/शुगर तपासणी करा.' },
          ]
        : [
            { title: 'Hand hygiene', body: 'Wash hands with soap before eating and after toilet use.' },
            { title: 'Dengue prevention', body: 'Avoid stagnant water; use covered storage and remove breeding sites.' },
            { title: 'Check BP regularly', body: 'If age 40+, get BP/sugar checked periodically.' },
          ];
    return { items, lang: l };
  }
}

