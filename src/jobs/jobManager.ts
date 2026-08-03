import type { ScheduledTask } from 'node-cron';
import { logger, toErrorContext } from '../lib/logger';

export class JobManager {
  private readonly cronTasks = new Map<string, ScheduledTask>();
  private readonly intervals = new Map<string, NodeJS.Timeout>();
  private readonly running = new Set<string>();

  registerCron(name: string, task: ScheduledTask): void {
    this.cronTasks.set(name, task);
  }

  registerInterval(name: string, timer: NodeJS.Timeout): void {
    this.intervals.set(name, timer);
  }

  async runExclusive(name: string, operation: () => Promise<void>): Promise<boolean> {
    if (this.running.has(name)) {
      logger.warn({ event: 'job.overlap.skipped', job: name }, 'Skipped overlapping job run');
      return false;
    }
    this.running.add(name);
    const started = Date.now();
    try {
      await operation();
      logger.info(
        { event: 'job.completed', job: name, durationMs: Date.now() - started },
        'Scheduled job completed',
      );
      return true;
    } catch (error) {
      logger.error(
        { event: 'job.failed', job: name, ...toErrorContext(error) },
        'Scheduled job failed',
      );
      return false;
    } finally {
      this.running.delete(name);
    }
  }

  stopAll(): void {
    for (const task of this.cronTasks.values()) void task.stop();
    for (const timer of this.intervals.values()) clearInterval(timer);
    this.cronTasks.clear();
    this.intervals.clear();
  }

  getState(): { cronJobs: number; intervals: number; running: string[] } {
    return {
      cronJobs: this.cronTasks.size,
      intervals: this.intervals.size,
      running: [...this.running],
    };
  }
}

export const jobManager = new JobManager();
