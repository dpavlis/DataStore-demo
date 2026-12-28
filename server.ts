import { createServer } from 'node:http';
import type { IncomingMessage } from 'node:http';
import { readFile } from 'node:fs/promises';
import { getOrder, listComments, listOrders } from './reading.ts';
import { addComment, changeStatus } from './writing.ts';
import { Refused, signIn, signOut, userOf } from './session.ts';
import { signedInUser, StoreError } from './store.ts';

const PORT = Number(process.env.PORT ?? 3000);
const STATUSES = ['NEW', 'PAID', 'SHIPPED'];
const FILES: Record<string, [string, string]> = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
};

class BadInput extends Error {}
class NotFound extends Error {}

async function route(request: IncomingMessage, url: URL): Promise<unknown> {
  const param = (name: string) => url.searchParams.get(name) || undefined;
  if (request.method === 'GET' && url.pathname === '/api/orders') {
    const page = await listOrders({ status: param('status'), country: param('country'), cursor: param('cursor') });
    return { orders: page.records, next: page.next };
  }

  const match = url.pathname.match(/^\/api\/orders\/(\d{1,15})(\/status|\/comments)?$/);
  if (!match) throw new NotFound();
  const orderId = Number(match[1]);

  if (request.method === 'GET' && !match[2]) {
    const order = await getOrder(orderId);
    if (!order) throw new NotFound();
    return { order, comments: await listComments(orderId) };
  }
  if (request.method === 'PUT' && match[2] === '/status') {
    const { from, to } = await readJson(request);
    if (!STATUSES.includes(from) || !STATUSES.includes(to)) throw new BadInput('Choose a status.');
    const order = await changeStatus(orderId, from, to);
    if (!order) throw new NotFound();
    return { order };
  }
  if (request.method === 'POST' && match[2] === '/comments') {
    const { id, text } = await readJson(request);
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) throw new BadInput('Reload the page and try again.');
    if (typeof text !== 'string' || !text.trim()) throw new BadInput('Write a comment.');
    if (text.length > 500) throw new BadInput('A comment has at most 500 characters.');
    // the author is the signed-in user, never a value from the browser
    const comment = { comment_id: id, order_id: orderId, author: signedInUser.getStore()!, text: text.trim() };
    if (!(await addComment(comment))) throw new NotFound();
    return { comments: await listComments(orderId) };
  }
  throw new NotFound();
}

async function readJson(request: IncomingMessage): Promise<any> {
  if (!request.headers['content-type']?.startsWith('application/json')) throw new BadInput('Send JSON.');
  let text = '';
  for await (const part of request.setEncoding('utf8')) {
    text += part;
    if (text.length > 10_000) throw new BadInput('The request is too long.');
  }
  try {
    return JSON.parse(text) ?? {};
  } catch {
    throw new BadInput('The request is not JSON.');
  }
}

/** The status and the text for the user. */
function explain(error: unknown): [number, string] {
  if (error instanceof Refused) return [error.status, error.message];
  if (error instanceof BadInput) return [400, error.message];
  if (error instanceof NotFound) return [404, 'This order does not exist, or you may not see it.'];
  console.error(error);
  if (!(error instanceof StoreError)) return [500, 'Something went wrong. Reload the page and try again.'];
  switch (error.code) {
    case 'CHANGED_MEANWHILE': return [409, 'The order was changed in the meantime. Check it and save again.'];
    case 'REJECTED': return [409, 'This comment was saved already.'];
    case 'SNAPSHOT_GONE': return [410, 'The list was refreshed.'];
    case 'ACT_AS_REFUSED':
    case 'NAMESPACE_NOT_FOUND': return [403, 'You have no access to these orders. Ask the administrator.'];
    case 'FORBIDDEN': return [403, 'You are not allowed to do this.'];
    case 'UNAUTHORIZED': return [502, 'The application cannot sign in to its data. Tell the administrator.'];
    default: return [502, 'The data cannot be loaded now. Try again in a moment.'];
  }
}

createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const send = (status: number, type: string, body: string | Buffer) => {
    response.writeHead(status, {
      'Content-Type': `${type}; charset=utf-8`,
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'",
      'Cache-Control': 'no-store',
    });
    response.end(body);
  };
  try {
    const file = FILES[url.pathname];
    if (file) return send(200, file[1], await readFile(new URL(file[0], import.meta.url)));
    let answer: unknown;
    if (request.method === 'POST' && url.pathname === '/api/sign-in') {
      const { user, password } = await readJson(request);
      answer = { user: await signIn(request, response, user, password) };
    } else if (request.method === 'POST' && url.pathname === '/api/sign-out') {
      await readJson(request);
      signOut(request, response);
      answer = {};
    } else {
      // the login comes from the session, never from what the browser sends
      const user = userOf(request);
      if (!user) throw new Refused(401, 'Please sign in.');
      answer = url.pathname === '/api/session' ? { user } : await signedInUser.run(user, () => route(request, url));
    }
    send(200, 'application/json', JSON.stringify(answer));
  } catch (error) {
    const [status, message] = explain(error);
    send(status, 'application/json', JSON.stringify({ message }));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Open http://localhost:${PORT}`));
