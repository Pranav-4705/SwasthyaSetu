import { z } from 'zod';

export const IdSchema = z.string().min(1);

export const WardSchema = z.object({
  id: IdSchema,
  name: z.string(),
  code: z.string(),
  zoneId: IdSchema,
});
export type Ward = z.infer<typeof WardSchema>;

export const ZoneSchema = z.object({
  id: IdSchema,
  name: z.string(),
  code: z.string(),
});
export type Zone = z.infer<typeof ZoneSchema>;

export const SlumClusterSchema = z.object({
  id: IdSchema,
  name: z.string(),
  wardId: IdSchema,
  isHighDensity: z.boolean(),
});
export type SlumCluster = z.infer<typeof SlumClusterSchema>;

export const FacilitySchema = z.object({
  id: IdSchema,
  name: z.string(),
  type: z.enum(['HOSPITAL', 'PHC', 'UPHC', 'DISPENSARY', 'LAB']),
  wardId: IdSchema.optional(),
  address: z.string(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
});
export type Facility = z.infer<typeof FacilitySchema>;

