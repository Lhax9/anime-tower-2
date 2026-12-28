import { NextResponse } from 'next/server';
import { getAdminSupabase } from '@/lib/server-supabase';
import { authenticatePlayer } from '@/lib/room-auth';
export const runtime = 'nodejs';
export async function GET(request: Request, { params }: { params: { code: string } }) {
  try {
    const code = params.code.toUpperCase();
    const me = await authenticatePlayer(code, request);
    if (!me) return NextResponse.json({ error: 'Sessione non valida. Rientra nella stanza.' }, { status: 401 });
    const db = getAdminSupabase();
    const [{ data: room }, { data: players }, { data: events }, { data: pending }] = await Promise.all([
      db.from('rooms').select('code,status,current_turn_seat,created_at').eq('code', code).single(),
      db.from('players').select('id,name,seat,category_ready,rematch').eq('room_code', code).order('seat'),
      db.from('game_events').select('id,player_id,player_name,character,accepted,created_at,proposal_type,category_guess').eq('room_code', code).order('created_at'),
      db.from('pending_proposals').select('id,proposer_id,responder_id,proposal_type,character,category_guess,created_at').eq('room_code', code).maybeSingle()
    ]);
    return NextResponse.json({ room, players: players || [], events: events || [], pendingProposal: pending || null, me: { id: me.id, name: me.name, seat: me.seat, categoryReady: me.category_ready } });
  } catch (e: any) { return NextResponse.json({ error: e.message || 'Errore del server.' }, { status: 500 }); }
}
