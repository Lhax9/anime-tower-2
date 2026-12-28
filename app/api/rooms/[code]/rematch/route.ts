import { NextResponse } from 'next/server';
import { getAdminSupabase } from '@/lib/server-supabase';
import { authenticatePlayer } from '@/lib/room-auth';
export const runtime = 'nodejs';

export async function POST(request: Request, { params }: { params: { code: string } }) {
  try {
    const code = params.code.toUpperCase();
    const me = await authenticatePlayer(code, request);
    if (!me) return NextResponse.json({ error: 'Sessione non valida.' }, { status: 401 });
    const { choice } = await request.json();
    if (choice !== 'rigioca' && choice !== 'esci') return NextResponse.json({ error: 'Scelta non valida.' }, { status: 400 });
    const db = getAdminSupabase();
    const { data: room } = await db.from('rooms').select('status').eq('code', code).single();
    if (room?.status !== 'finished') return NextResponse.json({ error: 'La partita non è conclusa.' }, { status: 409 });

    const { error } = await db.from('players').update({ rematch: choice }).eq('id', me.id);
    if (error) throw error;
    const { data: players, error: readError } = await db.from('players').select('rematch').eq('room_code', code);
    if (readError) throw readError;
    if (players?.length !== 2 || !players.every(p => p.rematch === 'rigioca'))
      return NextResponse.json({ ok: true, reset: false });

    // Entrambi vogliono rigiocare: stessa stanza, partita da zero.
    const steps = [
      () => db.from('pending_proposals').delete().eq('room_code', code),
      () => db.from('game_events').delete().eq('room_code', code),
      () => db.from('players').update({ category: null, category_ready: false, rematch: null }).eq('room_code', code),
      () => db.from('rooms').update({ status: 'playing', current_turn_seat: 1 }).eq('code', code),
    ];
    for (const step of steps) {
      const { error: stepError } = await step();
      if (stepError) throw stepError;
    }
    return NextResponse.json({ ok: true, reset: true });
  } catch (e: any) { return NextResponse.json({ error: e.message || 'Errore del server.' }, { status: 500 }); }
}
