import express, { NextFunction, Request, Response } from 'express';

import { violationPayloadSchema } from './schemas/violation.schema';
import { enqueueViolation, getJobStatus } from './services/takedown.service';

export const app = express();

app.use(express.json());

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

app.post(
  '/webhook/violation',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = violationPayloadSchema.safeParse(req.body);

      if (!parsed.success) {
        return res.status(400).json({
          message: 'Invalid payload',
          errors: parsed.error.issues.map((issue) => ({
            field: issue.path.join('.') || '(root)',
            message: issue.message,
          })),
        });
      }

      const enqueueResult = await enqueueViolation(parsed.data);

      return res.status(202).json({
        message: enqueueResult.deduplicated
          ? 'A matching job is already in progress'
          : 'Violation accepted for processing',
        jobId: enqueueResult.jobId,
        deduplicated: enqueueResult.deduplicated,
      });
    } catch (error) {
      return next(error);
    }
  },
);

app.get(
  '/jobs/:id',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      if (typeof id !== 'string' || !id.trim()) {
        return res.status(400).json({
          message: 'Invalid job id',
        });
      }

      const status = await getJobStatus(id);

      if (!status) {
        return res.status(404).json({
          message: 'Job not found',
        });
      }

      return res.status(200).json(status);
    } catch (error) {
      return next(error);
    }
  },
);

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message =
    error instanceof Error ? error.message : 'Unexpected internal error';

  return res.status(500).json({
    message,
  });
});
