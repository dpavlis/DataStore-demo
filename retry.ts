import { setTimeout as sleep } from 'node:timers/promises';
import { StoreError } from './store.ts';

const PASSING = ['UNREACHABLE', 'RATE_LIMITED', 'STORE_UNAVAILABLE', 'HTTP_502', 'HTTP_503', 'HTTP_504'];
const LONGEST_WAIT = 10;

export async function withRetry<T>(work: () => Promise<T>, alsoPassing: string[] = [], attempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof StoreError) || attempt >= attempts) throw error;
      if (![...PASSING, ...alsoPassing].includes(error.code)) throw error;
      const seconds = Number(error.details.retryAfterSeconds ?? attempt);
      if (seconds > LONGEST_WAIT) throw error;
      await sleep(seconds * 1000);
    }
  }
}
