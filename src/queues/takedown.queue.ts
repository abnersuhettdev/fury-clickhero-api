import { Queue } from 'bullmq';

import { env } from '../config/env';
import { redisConnection } from '../infra/redis';
import { ViolationPayload } from '../schemas/violation.schema';

export const buildIdempotencyKey = (tenantId: string, adId: string): string =>
  `idempotency:takedown:${tenantId}:${adId}`;

export const takedownQueue = new Queue<ViolationPayload>(env.QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: false,
    removeOnFail: false,
  },
});
