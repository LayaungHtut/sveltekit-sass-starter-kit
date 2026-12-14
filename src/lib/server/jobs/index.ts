import { and, asc, eq, inArray, lt, lte } from 'drizzle-orm';
import type { Database } from '$lib/server/db';
import { backgroundJobs, type JobStatus } from '$lib/server/db/schema';
import { errorDetails, type Logger } from '$lib/server/logger';

export interface JobRecord<TPayload = Record<string, unknown>> {
	id: string;
	type: string;
	payload: TPayload;
	status: JobStatus;
	attempts: number;
	maxAttempts: number;
	runAt: Date;
	lockedAt: Date | null;
	completedAt: Date | null;
	lastError: string | null;
}

export type JobHandler<TPayload = Record<string, unknown>> = (
	payload: TPayload,
	job: JobRecord<TPayload>
) => Promise<void> | void;

export interface EnqueueOptions {
	runAt?: Date;
	maxAttempts?: number;
}

export interface JobQueue {
	register<TPayload = Record<string, unknown>>(type: string, handler: JobHandler<TPayload>): void;
	enqueue<TPayload extends Record<string, unknown>>(
		type: string,
		payload: TPayload,
		options?: EnqueueOptions
	): Promise<{ id: string }>;
	processNext(): Promise<boolean>;
	processAll(limit?: number): Promise<number>;
	purgeFinished(olderThanMs?: number): Promise<number>;
	startPolling(intervalMs?: number): () => void;
}

/**
 * PostgreSQL-backed background job queue using `FOR UPDATE SKIP LOCKED`.
 * Works identically on PGlite in development/tests and PostgreSQL in production.
 */
export function createJobQueue(db: Database, logger: Logger): JobQueue {
	const handlers = new Map<string, JobHandler>();

	const claimNext = async (): Promise<JobRecord | null> => {
		return db.transaction(async (tx) => {
			const now = new Date();
			const [row] = await tx
				.select()
				.from(backgroundJobs)
				.where(and(eq(backgroundJobs.status, 'pending'), lte(backgroundJobs.runAt, now)))
				.orderBy(asc(backgroundJobs.runAt), asc(backgroundJobs.createdAt))
				.limit(1)
				.for('update', { skipLocked: true });

			if (!row) return null;

			const nextAttempts = row.attempts + 1;
			await tx
				.update(backgroundJobs)
				.set({
					status: 'running',
					attempts: nextAttempts,
					lockedAt: now,
					updatedAt: now
				})
				.where(eq(backgroundJobs.id, row.id));

			return {
				id: row.id,
				type: row.type,
				payload: (row.payload ?? {}) as Record<string, unknown>,
				status: 'running',
				attempts: nextAttempts,
				maxAttempts: row.maxAttempts,
				runAt: row.runAt,
				lockedAt: now,
				completedAt: row.completedAt,
				lastError: row.lastError
			};
		});
	};

	const queue: JobQueue = {
		register(type, handler) {
			handlers.set(type, handler as JobHandler);
		},

		async enqueue(type, payload, options = {}) {
			const [inserted] = await db
				.insert(backgroundJobs)
				.values({
					type,
					payload,
					status: 'pending',
					runAt: options.runAt ?? new Date(),
					maxAttempts: options.maxAttempts ?? 3
				})
				.returning({ id: backgroundJobs.id });
			return { id: inserted.id };
		},

		async processNext() {
			const job = await claimNext();
			if (!job) return false;

			const handler = handlers.get(job.type);
			if (!handler) {
				const message = `No job handler registered for type "${job.type}"`;
				logger.error(message, { jobId: job.id, jobType: job.type });
				await db
					.update(backgroundJobs)
					.set({
						status: 'failed',
						lastError: message,
						completedAt: new Date(),
						updatedAt: new Date()
					})
					.where(eq(backgroundJobs.id, job.id));
				return true;
			}

			try {
				await handler(job.payload, job);
				await db
					.update(backgroundJobs)
					.set({
						status: 'completed',
						completedAt: new Date(),
						lastError: null,
						updatedAt: new Date()
					})
					.where(eq(backgroundJobs.id, job.id));
			} catch (err) {
				const details = errorDetails(err);
				const message =
					'message' in details && details.message ? String(details.message) : String(err);
				const shouldRetry = job.attempts < job.maxAttempts;
				const backoffMs = Math.min(2 ** job.attempts * 5_000, 30 * 60_000);
				const nextRunAt = new Date(Date.now() + backoffMs);

				logger.warn('Background job failed', {
					jobId: job.id,
					jobType: job.type,
					attempts: job.attempts,
					maxAttempts: job.maxAttempts,
					retrying: shouldRetry,
					error: message
				});

				await db
					.update(backgroundJobs)
					.set({
						status: shouldRetry ? 'pending' : 'failed',
						runAt: shouldRetry ? nextRunAt : job.runAt,
						completedAt: shouldRetry ? null : new Date(),
						lastError: message.slice(0, 1000),
						updatedAt: new Date()
					})
					.where(eq(backgroundJobs.id, job.id));
			}

			return true;
		},

		async processAll(limit = 50) {
			let processed = 0;
			while (processed < limit) {
				const ran = await queue.processNext();
				if (!ran) break;
				processed++;
			}
			return processed;
		},

		async purgeFinished(olderThanMs = 7 * 24 * 60 * 60 * 1000) {
			const cutoff = new Date(Date.now() - olderThanMs);
			const deleted = await db
				.delete(backgroundJobs)
				.where(
					and(
						inArray(backgroundJobs.status, ['completed', 'failed']),
						lt(backgroundJobs.completedAt, cutoff)
					)
				)
				.returning({ id: backgroundJobs.id });
			return deleted.length;
		},

		startPolling(intervalMs = 5_000) {
			let running = false;
			const tick = async () => {
				if (running) return;
				running = true;
				try {
					await queue.processAll();
				} catch (err) {
					logger.error('Job worker poll failed', { error: errorDetails(err) });
				} finally {
					running = false;
				}
			};
			const timer = setInterval(tick, intervalMs);
			timer.unref?.();
			return () => clearInterval(timer);
		}
	};

	return queue;
}
