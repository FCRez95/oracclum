import { jwtVerify, JWTPayload } from 'jose';
import { backendApiUrl } from '@/config/appConfig';
import { isDemoAccessToken, isFrontendMockDemoSession } from '@/demo/demoMode';
import { getSessionSecret } from './sessionSecret';

export interface SessionData extends JWTPayload {
  accessToken: string;
  userData: string;
  taboolaData: string;
  contract: { id_user: number; contract_signed: boolean; signed_at?: string | null };
  metaData?: string;
  demoMode?: "frontend-mock" | "backend-demo";
}

export async function verifySession(token: string | undefined): Promise<SessionData | null> {
  if (!token) return null;

  const secretKey = getSessionSecret();
  if (!secretKey) return null;

  try {
    const encodedKey = new TextEncoder().encode(secretKey);
    const { payload } = await jwtVerify(token, encodedKey, { algorithms: ['HS256'] });
    return payload as SessionData;
  } catch {
    return null;
  }
}

export async function verifyActiveSession(token: string | undefined): Promise<SessionData | null> {
  const session = await verifySession(token);
  if (typeof session?.accessToken !== 'string' || !session.accessToken) return null;

  if (isFrontendMockDemoSession(session) && isDemoAccessToken(session.accessToken)) {
    return session;
  }

  try {
    const response = await fetch(`${backendApiUrl}session/status`, {
      cache: 'no-store',
      headers: { 'x-access-token': session.accessToken },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    return response.status === 204 ? session : null;
  } catch {
    return null;
  }
}
