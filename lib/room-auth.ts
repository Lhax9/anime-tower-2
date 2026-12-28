import { createHash, timingSafeEqual } from 'crypto';
import { getAdminSupabase } from './server-supabase';

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function authenticatePlayer(code: string, request: Request) {
  const token = request.headers.get('x-player-token') || '';
  if (token.length < 32) return null;
  const db = getAdminSupabase();
  const { data: players, error } = await db.from('players').select('id, room_code, name, seat, token_hash, category_ready').eq('room_code', code.toUpperCase());
  if (error || !players) return null;
  const hashed = hashToken(token);
  const player = players.find((p: any) => {
    const stored = String(p.token_hash || '');
    if (stored.length !== hashed.length) return false;
    return timingSafeEqual(Buffer.from(stored), Buffer.from(hashed));
  });
  return player || null;
}
