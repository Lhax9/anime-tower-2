import { NextResponse } from 'next/server';
import { getAdminSupabase } from '@/lib/server-supabase';
import { authenticatePlayer } from '@/lib/room-auth';
export const runtime = 'nodejs';

export async function POST(request: Request, { params }: { params: { code: string } }) {
  try {
    const code = params.code.toUpperCase();
    const me = await authenticatePlayer(code, request);
    if (!me) return NextResponse.json({ error: 'Sessione non valida.' }, { status: 401 });
    const body = await request.json();
    const proposalType = body.proposalType === 'category' ? 'category' : 'character';
    const character = body.character;
    const categoryGuess = typeof body.categoryGuess === 'string' ? body.categoryGuess.trim() : '';
    if (proposalType === 'character' && (!character || typeof character.id !== 'number' || typeof character.name !== 'string'))
      return NextResponse.json({ error: 'Personaggio non valido.' }, { status: 400 });
    if (proposalType === 'category' && (categoryGuess.length < 2 || categoryGuess.length > 120))
      return NextResponse.json({ error: 'Scrivi una categoria valida (da 2 a 120 caratteri).' }, { status: 400 });
    const db = getAdminSupabase();
    const [{ data: room }, { data: players }] = await Promise.all([
      db.from('rooms').select('current_turn_seat,status').eq('code', code).single(),
      db.from('players').select('id,seat,category_ready').eq('room_code', code).order('seat')
    ]);
    if (!room || room.status !== 'playing' || !players || players.length !== 2 || !players.every(p => p.category_ready))
      return NextResponse.json({ error: 'La partita non è ancora pronta.' }, { status: 409 });
    if (room.current_turn_seat !== me.seat)
      return NextResponse.json({ error: 'Non è il tuo turno.' }, { status: 409 });
    const opponent = players.find(p => p.id !== me.id);
    if (!opponent) return NextResponse.json({ error: 'Avversario non trovato.' }, { status: 409 });
    const { data: existing } = await db.from('pending_proposals').select('id').eq('room_code', code).maybeSingle();
    if (existing) return NextResponse.json({ error: 'C’è già una proposta in attesa di risposta.' }, { status: 409 });
    const { error } = await db.from('pending_proposals').insert({
      room_code: code, proposer_id: me.id, responder_id: opponent.id,
      proposal_type: proposalType, character: proposalType === 'character' ? character : null,
      category_guess: proposalType === 'category' ? categoryGuess : null
    });
    if (error) return NextResponse.json({ error: 'Proposta non inviata. Aggiorna la stanza e riprova.' }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (e: any) { return NextResponse.json({ error: e.message || 'Errore del server.' }, { status: 500 }); }
}
