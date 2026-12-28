import { NextResponse } from 'next/server';
import { randomBytes, randomUUID } from 'crypto';
import { getAdminSupabase } from '@/lib/server-supabase';
import { hashToken } from '@/lib/room-auth';

export const runtime = 'nodejs';
function makeCode() { return randomBytes(4).toString('hex').toUpperCase().match(/.{1,4}/g)!.join('-'); }

export async function POST(request: Request) {
  try {
    const { action, name, code } = await request.json();
    const nickname = String(name || '').trim().slice(0, 24);
    if (!nickname) return NextResponse.json({ error: 'Inserisci un nickname.' }, { status: 400 });
    const db = getAdminSupabase();
    if (action === 'create') {
      let roomCode = makeCode();
      let created = false;
      for (let i = 0; i < 5 && !created; i++) {
        const { error } = await db.from('rooms').insert({ code: roomCode, status: 'waiting' });
        if (!error) created = true; else roomCode = makeCode();
      }
      if (!created) return NextResponse.json({ error: 'Non riesco a creare la stanza. Riprova.' }, { status: 500 });
      const id = randomUUID(); const token = randomBytes(32).toString('hex');
      const { error } = await db.from('players').insert({ id, room_code: roomCode, name: nickname, seat: 1, token_hash: hashToken(token) });
      if (error) { await db.from('rooms').delete().eq('code', roomCode); return NextResponse.json({ error: 'Errore durante la creazione del giocatore.' }, { status: 500 }); }
      return NextResponse.json({ code: roomCode, playerId: id, token });
    }
    if (action === 'join') {
      const roomCode = String(code || '').trim().toUpperCase();
      const { data: room } = await db.from('rooms').select('code,status').eq('code', roomCode).maybeSingle();
      if (!room || room.status !== 'waiting') return NextResponse.json({ error: 'Stanza non trovata o non disponibile.' }, { status: 404 });
      const { data: players } = await db.from('players').select('seat').eq('room_code', roomCode);
      if ((players || []).length >= 2) return NextResponse.json({ error: 'Questa stanza è già piena.' }, { status: 409 });
      const seat = (players || []).some((p: any) => p.seat === 1) ? 2 : 1;
      const id = randomUUID(); const token = randomBytes(32).toString('hex');
      const { error } = await db.from('players').insert({ id, room_code: roomCode, name: nickname, seat, token_hash: hashToken(token) });
      if (error) return NextResponse.json({ error: 'Non è stato possibile entrare nella stanza. Riprova.' }, { status: 409 });
      if (seat === 2) await db.from('rooms').update({ status: 'playing' }).eq('code', roomCode);
      return NextResponse.json({ code: roomCode, playerId: id, token });
    }
    return NextResponse.json({ error: 'Azione non riconosciuta.' }, { status: 400 });
  } catch (e: any) { return NextResponse.json({ error: e.message || 'Errore del server.' }, { status: 500 }); }
}
