import { z } from 'zod';

const VIOLATION_TYPES = [
  'PROHIBITED_TERM',
  'BRAND_VIOLATION',
  'COMPLIANCE_FAIL',
] as const;
const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;

export const violationTypeSchema = z.enum(VIOLATION_TYPES, {
  error: `violationType must be one of: ${VIOLATION_TYPES.join(', ')}`,
});

export const severitySchema = z.enum(SEVERITIES, {
  error: `severity must be one of: ${SEVERITIES.join(', ')}`,
});

export const violationPayloadSchema = z.object({
  adId: z
    .string({ error: 'adId is required and must be a string' })
    .min(1, 'adId must not be empty'),
  tenantId: z
    .string({ error: 'tenantId is required and must be a string' })
    .min(1, 'tenantId must not be empty'),
  violationType: violationTypeSchema,
  severity: severitySchema,
  detectedAt: z
    .string({ error: 'detectedAt is required and must be a string' })
    .datetime({
      message:
        'detectedAt must be a valid ISO 8601 datetime (e.g. 2026-05-21T10:00:00.000Z)',
    }),
});

export type ViolationPayload = z.infer<typeof violationPayloadSchema>;
