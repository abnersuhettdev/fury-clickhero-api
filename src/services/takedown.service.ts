import { randomUUID } from 'crypto';

import { env } from '../config/env';
import { redisConnection } from '../infra/redis';
import { buildIdempotencyKey, takedownQueue } from '../queues/takedown.queue';
import { ViolationPayload } from '../schemas/violation.schema';

export type EnqueueResult = {
  jobId: string;
  deduplicated: boolean;
};

export async function enqueueViolation(
  payload: ViolationPayload,
): Promise<EnqueueResult> {
  const idempotencyKey = buildIdempotencyKey(payload.tenantId, payload.adId);
  const candidateJobId = randomUUID();

  const lockResult = await redisConnection.set(
    idempotencyKey,
    candidateJobId,
    'EX',
    env.IDEMPOTENCY_TTL_SECONDS,
    'NX',
  );

  if (lockResult !== 'OK') {
    const existingJobId = await redisConnection.get(idempotencyKey);

    if (!existingJobId) {
      throw new Error('Unable to resolve existing job for idempotent request');
    }

    return {
      jobId: existingJobId,
      deduplicated: true,
    };
  }

  try {
    const job = await takedownQueue.add('takedown', payload, {
      jobId: candidateJobId,
    });

    return {
      jobId: String(job.id),
      deduplicated: false,
    };
  } catch (error) {
    await redisConnection.del(idempotencyKey);
    throw error;
  }
}

export type JobStatusResponse = {
  jobId: string;
  status: string;
  attempts: number;
  result: unknown;
  error: string | null;
};

export async function getJobStatus(
  jobId: string,
): Promise<JobStatusResponse | null> {
  const job = await takedownQueue.getJob(jobId);

  if (!job) {
    return null;
  }

  const state = await job.getState();

  return {
    jobId: String(job.id),
    status: state,
    attempts: job.attemptsMade,
    result: job.returnvalue ?? null,
    error: job.failedReason || null,
  };
}
