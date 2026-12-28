import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { call, StoreError } from './store.ts';

/** A session ends this long after the sign-in, whether it was used or not. */
const SECONDS = 8 * 60 * 60;
const sessions = new Map<string, { user: string; ends: number }>();

interface Check {
  valid: boolean;
  user: string | null;
  reason: 'PASSWORD_CHANGE_REQUIRED' | null;
}

/** A refusal of your server, with the status and the text for the user. */
export class Refused extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Lets the Data Store check the name and the password, and starts a session. */
export async function signIn(request: IncomingMessage, response: ServerResponse, user: unknown, password: unknown): Promise<string> {
  if (typeof user !== 'string' || typeof password !== 'string' || !user || !password || password.length > 1024) {
    throw new Refused(400, 'Enter your user name and password.');
  }
  let check: Check;
  try {
    check = await call<Check>('POST', '/sign-in-checks', { body: { user, password } });
  } catch (error) {
    if (!(error instanceof StoreError)) throw error;
    if (error.code === 'RATE_LIMITED') {
      const seconds = Number(error.details.retryAfterSeconds ?? 60);
      throw new Refused(429, `Too many attempts. Try again in ${seconds} seconds.`);
    }
    // the status and the code only: nothing of what the user typed belongs in the log
    console.error(`The sign-in check failed: ${error.status} ${error.code}`);
    if (error.status === 401 || error.status === 403) {
      throw new Refused(502, 'The application cannot sign in to its data. Tell the administrator.');
    }
    throw new Refused(502, 'The Data Store cannot be reached. Try again in a moment.');
  }
  if (check.reason === 'PASSWORD_CHANGE_REQUIRED') {
    throw new Refused(403, 'Your password has to be changed before you can sign in. Ask the administrator.');
  }
  if (!check.valid || !check.user) {
    throw new Refused(401, 'The user name or password is wrong, or you may not use this application.');
  }
  // a new id at every sign-in, so that an id known before it is worth nothing
  sessions.delete(sessionId(request));
  for (const [id, session] of sessions) {
    if (session.ends <= Date.now()) sessions.delete(id);
  }
  const id = randomBytes(32).toString('base64url');
  // the login as the Server writes it, not as the user typed it
  sessions.set(id, { user: check.user, ends: Date.now() + SECONDS * 1000 });
  setCookie(request, response, id, SECONDS);
  return check.user;
}

/** The login of the user of the session, or undefined without a session. */
export function userOf(request: IncomingMessage): string | undefined {
  const session = sessions.get(sessionId(request));
  return session && session.ends > Date.now() ? session.user : undefined;
}

export function signOut(request: IncomingMessage, response: ServerResponse): void {
  sessions.delete(sessionId(request));
  setCookie(request, response, '', 0);
}

function sessionId(request: IncomingMessage): string {
  return request.headers.cookie?.match(/(?:^|;\s*)orders_session=([\w-]+)/)?.[1] ?? '';
}

function setCookie(request: IncomingMessage, response: ServerResponse, id: string, seconds: number): void {
  // a browser sends a Secure cookie over HTTPS only, and not every browser makes an exception for this computer
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(request.headers.host ?? '');
  const secure = local ? '' : '; Secure';
  response.setHeader('Set-Cookie', `orders_session=${id}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure}`);
}
