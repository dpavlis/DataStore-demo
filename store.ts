import { AsyncLocalStorage } from 'node:async_hooks';

const BASE = process.env.STORE_URL ?? '';
const TOKEN = process.env.STORE_TOKEN ?? '';

/** The login of the user for whom the calls of the current request are made. */
export const signedInUser = new AsyncLocalStorage<string>();

export interface RecordPage<T> {
  dataset: string;
  schemaVersion: number;
  records: T[];
  next: string | null;
  position: string | null;
  policyFiltered?: boolean;
  warnings?: string[];
}

export interface QueryResult<T> {
  records: T[];
  rowCount: number;
  truncated?: boolean;
  policyFiltered?: boolean;
  warnings?: string[];
}

export interface WriteResult {
  written: number;
  committed: boolean;
  rejectedCount: number;
  rejected: { position: number; reason: string }[];
}

export interface CallOptions {
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  headers?: Record<string, string>;
  token?: string;
  timeoutMs?: number;
}

export class StoreError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function call<T>(method: string, path: string, options: CallOptions = {}): Promise<T> {
  const url = new URL(BASE + path);
  for (const [name, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) url.searchParams.set(name, String(value));
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${options.token ?? TOKEN}`,
    ...options.headers,
  };
  // a call with a token of its own is made as the owner of that token
  const user = options.token === undefined ? signedInUser.getStore() : undefined;
  if (user !== undefined) headers['X-Clover-Act-As'] = encodeURIComponent(user);
  let body: string | undefined;
  if (typeof options.body === 'string') {
    body = options.body;
  } else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    headers['Content-Type'] = 'application/json';
  }

  let status: number;
  let text: string;
  try {
    const signal = AbortSignal.timeout(options.timeoutMs ?? 30_000);
    const response = await fetch(url, { method, headers, body, signal });
    status = response.status;
    text = await response.text();
  } catch (error) {
    throw new StoreError(0, 'UNREACHABLE', `No answer from the Data Store: ${error}`);
  }

  let answer: any = null;
  try {
    answer = text ? JSON.parse(text) : null;
  } catch {
    throw new StoreError(status, 'NOT_JSON', 'The answer is not JSON. Check the address of the Data Store.');
  }
  if (status >= 200 && status < 300) return answer as T;
  throw new StoreError(status, answer?.code ?? `HTTP_${status}`, answer?.message ?? 'The call failed', answer?.details);
}

/** The path of one record; the values of the key in the order of the key. */
export function recordPath(dataset: string, ...key: (string | number)[]): string {
  return `/datasets/${dataset}/records/${key.map((value) => encodeURIComponent(value)).join(',')}`;
}
