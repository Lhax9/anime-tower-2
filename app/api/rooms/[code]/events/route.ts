import { NextResponse } from 'next/server';
import { getAdminSupabase } from '@/lib/server-supabase';
import { authenticatePlayer } from '@/lib/room-auth';
export const runtime = 'nodejs';
export async function POST(request: Request, { params }: { params: { code: string } }) {
  try {
    const code = params.code.toUpperCase();
    const me = await authenticatePlayer(code, request);
    if (!me) return NextResponse.json({ error: 'Sessione non valida.' }, { status: 401 });
    const { character, accepted } = await request.json();
    if (!character || typeof character.id !== 'number' || typeof character.name !== 'string' || typeof accepted !== 'boolean') return NextResponse.json({ error: 'Dati del personaggio non validi.' }, { status: 400 });
    const db = getAdminSupabase();
    const { error } = await db.from('game_events').insert({ room_code: code, player_id: me.id, player_name: me.name, character, accepted });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e: any) { return NextResponse.json({ error: e.message || 'Errore del server.' }, { status: 500 }); }
}
