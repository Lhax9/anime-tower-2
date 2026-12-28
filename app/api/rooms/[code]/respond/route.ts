import { NextResponse } from 'next/server';
import { getAdminSupabase } from '@/lib/server-supabase';
import { authenticatePlayer } from '@/lib/room-auth';
export const runtime = 'nodejs';

export async function POST(request: Request, { params }: { params: { code: string } }) {
  try {
    const code = params.code.toUpperCase();
    const me = await authenticatePlayer(code, request);
    if (!me) return NextResponse.json({ error: 'Sessione non valida.' }, { status: 401 });
    const { accepted } = await request.json();
    if (typeof accepted !== 'boolean') return NextResponse.json({ error: 'Risposta non valida.' }, { status: 400 });
    const db = getAdminSupabase();
    const { data: pending } = await db.from('pending_proposals').select('*').eq('room_code', code).maybeSingle();
    if (!pending) return NextResponse.json({ error: 'Non ci sono proposte da confermare.' }, { status: 404 });
    if (pending.responder_id !== me.id) return NextResponse.json({ error: 'Solo l’avversario può rispondere.' }, { status: 403 });
    const { data: removed } = await db.from('pending_proposals').delete().eq('id', pending.id).eq('responder_id', me.id).select('id').maybeSingle();
    if (!removed) return NextResponse.json({ error: 'Proposta già gestita. Aggiorna la stanza.' }, { status: 409 });
    const { data: proposer } = await db.from('players').select('name').eq('id', pending.proposer_id).single();
    const isCategory = pending.proposal_type === 'category';
    const { error: eventError } = await db.from('game_events').insert({
      room_code: code, player_id: pending.proposer_id, player_name: proposer?.name || 'Giocatore',
      proposal_type: pending.proposal_type || 'character', character: pending.character || null,
      category_guess: pending.category_guess || null, accepted
    });
    if (eventError) throw eventError;
    if (isCategory && accepted) {
      const { error } = await db.from('rooms').update({ status: 'finished' }).eq('code', code);
      if (error) throw error;
      return NextResponse.json({ ok: true, finished: true });
    }
    const { error: turnError } = await db.from('rooms').update({ current_turn_seat: me.seat }).eq('code', code);
    if (turnError) throw turnError;
    return NextResponse.json({ ok: true, finished: false });
  } catch (e: any) { return NextResponse.json({ error: e.message || 'Errore del server.' }, { status: 500 }); }
}
