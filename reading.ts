import { call, recordPath, StoreError } from './store.ts';
import type { QueryResult, RecordPage } from './store.ts';
import type { OrderComments, Orders } from './records.ts';

export interface OrderFilter {
  status?: string;
  country?: string;
  since?: string;
  cursor?: string;
}

function filterOf(conditions: object[]): string | undefined {
  if (!conditions.length) return undefined;
  return JSON.stringify(conditions.length === 1 ? conditions[0] : { and: conditions });
}

export async function listOrders(filter: OrderFilter): Promise<RecordPage<Orders>> {
  const conditions = [];
  if (filter.status) conditions.push({ field: 'status', op: '=', value: filter.status });
  if (filter.country) conditions.push({ field: 'country', op: '=', value: filter.country });
  if (filter.since) conditions.push({ field: 'ordered_at', op: '>=', value: filter.since });

  return call('GET', '/datasets/shop.orders/records', {
    query: {
      limit: 50,
      sort: '-ordered_at,order_id',
      fields: 'order_id,customer_id,country,status,amount,ordered_at',
      filter: filterOf(conditions),
      cursor: filter.cursor,
    },
  });
}

export async function getOrder(orderId: number): Promise<Orders | null> {
  try {
    return await call<Orders>('GET', recordPath('shop.orders', orderId));
  } catch (error) {
    if (error instanceof StoreError && error.code === 'RECORD_NOT_FOUND') return null;
    throw error;
  }
}

export interface CustomerTotal {
  name: string;
  orders: number;
  amount: number;
}

export async function bestCustomers(since: string): Promise<CustomerTotal[]> {
  const result = await call<QueryResult<CustomerTotal>>('POST', '/query', {
    body: {
      sql: `SELECT c.name, COUNT(*) AS orders, SUM(o.amount) AS amount
              FROM shop.orders o
              JOIN shop.customers c ON c.customer_id = o.customer_id
             WHERE o.ordered_at >= :since
             GROUP BY c.name
             ORDER BY amount DESC`,
      parameters: { since },
      maxRows: 10,
      readOnly: true,
    },
  });
  return result.records;
}

export interface Preview<T> {
  previewId: string | null;
  seconds: number;
  result?: QueryResult<T>;
}

export function startPreview<T>(
  sql: string,
  parameters: Record<string, unknown> = {},
  token?: string,
): Promise<Preview<T>> {
  return call('POST', '/query/previews', { body: { sql, parameters, maxRows: 1000 }, token });
}

export function askPreview<T>(previewId: string, token?: string): Promise<Preview<T>> {
  return call('GET', `/query/previews/${encodeURIComponent(previewId)}`, { token });
}

export function cancelPreview(previewId: string, token?: string): Promise<void> {
  return call('DELETE', `/query/previews/${encodeURIComponent(previewId)}`, { token });
}

export interface Replica {
  groupId: number;
  name: string;
  state: string;
  asOf: string | null;
  nextRefreshAt: string | null;
}

export async function findReplica(dataset: string, token?: string): Promise<Replica | undefined> {
  let cursor: string | undefined;
  do {
    const page = await call<{ members: Replica[]; nextCursor: string | null }>('GET', '/replicas', {
      query: { limit: 1000, cursor },
      token,
    });
    const found = page.members.find((replica) => replica.name === dataset);
    if (found) return found;
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return undefined;
}

export async function listComments(orderId: number): Promise<OrderComments[]> {
  const page = await call<RecordPage<OrderComments>>('GET', '/datasets/shop.order_comments/records', {
    query: {
      filter: JSON.stringify({ field: 'order_id', op: '=', value: orderId }),
      limit: 200,
    },
  });
  return page.records.sort((a, b) => a.created_at.localeCompare(b.created_at));
}
