import { randomUUID } from 'node:crypto';
import { getOrder } from './reading.ts';
import { withRetry } from './retry.ts';
import { call, recordPath, StoreError } from './store.ts';
import type { WriteResult } from './store.ts';
import type { OrderComments, Orders } from './records.ts';

export async function addComment(comment: Omit<OrderComments, 'created_at'>): Promise<boolean> {
  if (!(await getOrder(comment.order_id))) return false;

  const headers = { 'Idempotency-Key': randomUUID() };
  const body = [{ ...comment, created_at: new Date().toISOString() }];
  const result = await withRetry(() =>
    call<WriteResult>('POST', '/datasets/shop.order_comments/records', {
      query: { schemaVersion: 1, failOnReject: true },
      headers,
      body,
    }), ['CONFLICT']);
  if (!result.committed) throw new StoreError(409, 'REJECTED', result.rejected[0].reason);
  return true;
}

export async function changeStatus(orderId: number, from: string, to: string): Promise<Orders | null> {
  const order = await getOrder(orderId);
  if (!order) return null;
  if (order.status !== from) {
    throw new StoreError(409, 'CHANGED_MEANWHILE', `The status is now ${order.status}`);
  }
  return call<Orders>('PUT', recordPath('shop.orders', orderId), {
    query: { schemaVersion: 1 },
    body: { ...order, status: to },
  });
}

export async function deleteComment(commentId: string): Promise<void> {
  try {
    await call('DELETE', recordPath('shop.order_comments', commentId));
  } catch (error) {
    if (!(error instanceof StoreError && error.code === 'RECORD_NOT_FOUND')) throw error;
  }
}
