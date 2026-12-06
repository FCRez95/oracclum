import { cookies } from 'next/headers';
import { verifyActiveSession } from '@/lib/session';

export async function getSessionData() {
  const cookieStore = await cookies();
  const session = cookieStore.get('session')?.value;
  return verifyActiveSession(session);
}
