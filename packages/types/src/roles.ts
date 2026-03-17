import { z } from 'zod';

export const RoleSchema = z.enum([
  'SUPER_ADMIN',
  'ADMIN',
  'MEDICAL_OFFICER',
  'ASHA_WORKER',
  'HOSPITAL_STAFF',
  'CITIZEN',
]);
export type Role = z.infer<typeof RoleSchema>;

