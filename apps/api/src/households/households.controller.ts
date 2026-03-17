import { Body, Controller, Get, Param, Post, Query, Req, UseGuards, UsePipes } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { HouseholdsService } from './households.service';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { z } from 'zod';

const ListSchema = z.object({
  q: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const VisitSchema = z.object({
  householdId: z.string().min(1),
  visitDate: z.coerce.date().default(() => new Date()),
  notes: z.string().optional(),
  nextFollowUpAt: z.coerce.date().optional(),
  symptoms: z
    .object({
      fever: z.boolean().optional(),
      cough: z.boolean().optional(),
      diarrhea: z.boolean().optional(),
      breathlessness: z.boolean().optional(),
      other: z.string().optional(),
    })
    .optional(),
  maternalUpdates: z
    .array(
      z.object({
        citizenId: z.string().min(1),
        isHighRisk: z.boolean().optional(),
        ancVisits: z.number().int().min(0).max(20).optional(),
        hb: z.number().min(5).max(20).optional(),
      }),
    )
    .optional(),
  childUpdates: z
    .array(
      z.object({
        citizenId: z.string().min(1),
        stuntingRisk: z.boolean().optional(),
        wastingRisk: z.boolean().optional(),
        muacMm: z.number().int().min(80).max(200).optional(),
      }),
    )
    .optional(),
  adolescentUpdates: z
    .array(
      z.object({
        citizenId: z.string().min(1),
        anemiaRisk: z.boolean().optional(),
        mentalHealthFlags: z.string().optional(),
      }),
    )
    .optional(),
  elderlyUpdates: z
    .array(
      z.object({
        citizenId: z.string().min(1),
        fallRisk: z.boolean().optional(),
        ncdRisk: z.boolean().optional(),
        followUpNeeded: z.boolean().optional(),
      }),
    )
    .optional(),
});

@UseGuards(AuthGuard('jwt'))
@Controller('worker')
export class HouseholdsController {
  constructor(private readonly households: HouseholdsService) {}

  @Get('households')
  async assignedHouseholds(@Req() req: any, @Query() query: any) {
    const parsed = ListSchema.parse(query);
    const data = await this.households.listAssignedHouseholds(req.user.id, parsed);
    return data;
  }

  @Get('households/:id')
  async household(@Req() req: any, @Param('id') id: string) {
    return await this.households.getHouseholdDetail(req.user.id, id);
  }

  @Post('visits')
  async createVisit(@Req() req: any, @Body(new ZodValidationPipe(VisitSchema)) body: z.infer<typeof VisitSchema>) {
    const visit = await this.households.createVisit({
      userId: req.user.id,
      householdId: body.householdId,
      visitDate: body.visitDate,
      notes: body.notes,
      nextFollowUpAt: body.nextFollowUpAt,
      symptomsJson: body.symptoms,
      maternalUpdates: body.maternalUpdates,
      childUpdates: body.childUpdates,
      adolescentUpdates: body.adolescentUpdates,
      elderlyUpdates: body.elderlyUpdates,
    });
    return { visit };
  }

  @Get('next-followups')
  async nextFollowUps(@Req() req: any, @Query('limit') limit?: string) {
    const l = limit ? Math.min(100, Math.max(1, Number(limit))) : 20;
    return { items: await this.households.nextFollowUps(req.user.id, l) };
  }
}

