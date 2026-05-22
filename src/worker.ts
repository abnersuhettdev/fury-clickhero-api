import axios from 'axios';
import { Worker } from 'bullmq';

import { env } from './config/env';
import { redisConnection } from './infra/redis';
import { buildIdempotencyKey } from './queues/takedown.queue';
import { ViolationPayload } from './schemas/violation.schema';

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection in worker:', reason);
});

function extractErrorMessage(err: unknown): string {
  if (err == null) return 'Unknown error';
  if (err instanceof Error) {
    const base = err.message || err.constructor.name;
    const code = (err as NodeJS.ErrnoException).code;
    const rawCause: unknown = (err as unknown as Record<string, unknown>)[
      'cause'
    ];
    const cause = rawCause instanceof Error ? rawCause.message : undefined;
    return [code, base, cause].filter(Boolean).join(' — ');
  }
  return String(err);
}

const worker = new Worker<ViolationPayload>(
  env.QUEUE_NAME,
  async (job) => {
    try {
      const response = await axios.get(env.META_SIMULATION_URL, {
        timeout: env.HTTP_TIMEOUT_MS,
        validateStatus: () => true,
      });

      if (response.status < 200 || response.status >= 300) {
        throw new Error(`External API returned status ${response.status}`);
      }

      return {
        success: true,
        httpStatus: response.status,
        processedAt: new Date().toISOString(),
      };
    } catch (err) {
      const msg = extractErrorMessage(err);
      const maxAttempts = job.opts.attempts ?? 1;
      const isLastAttempt = job.attemptsMade + 1 >= maxAttempts;
      console.error(
        `[worker] Job ${job.id} | ${isLastAttempt ? 'FINAL ATTEMPT' : 'retrying'} | ${msg}`,
      );
      throw err;
    }
  },
  { connection: redisConnection },
);

worker.on('error', (err) => {
  console.error('Worker error:', err.message);
});

worker.on('completed', async (job) => {
  try {
    console.log(`Job ${job.id} completed (attempts: ${job.attemptsMade})`);
    const key = buildIdempotencyKey(job.data.tenantId, job.data.adId);
    await redisConnection.del(key);
  } catch (err) {
    console.error('Error in completed handler:', err);
  }
});

worker.on('failed', async (job, error) => {
  try {
    if (!job) {
      console.error('[worker] Job failed before being created', error);
      return;
    }

    const configuredAttempts =
      typeof job.opts.attempts === 'number' ? job.opts.attempts : 1;
    const isFinalFailure = job.attemptsMade >= configuredAttempts;

    if (isFinalFailure) {
      console.error(
        `[worker] Job ${job.id} exhausted all ${configuredAttempts} attempts — moving to failed`,
      );
      const key = buildIdempotencyKey(job.data.tenantId, job.data.adId);
      await redisConnection.del(key);
    }
  } catch (err) {
    console.error('[worker] Error in failed handler:', err);
  }
});

console.log(`Worker listening to queue '${env.QUEUE_NAME}'`);
