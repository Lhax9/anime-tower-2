import { NextResponse } from 'next/server';
import { getAdminSupabase } from '@/lib/server-supabase';
import { authenticatePlayer } from '@/lib/room-auth';
export const runtime = 'nodejs';
export async function POST(request: Request, { params }: { params: { code: string } }) {
  try {
    const code = params.code.toUpperCase();
    const me = await authenticatePlayer(code, request);
    if (!me) return NextResponse.json({ error: 'Sessione non valida.' }, { status: 401 });
    const { category } = await request.json();
    const value = String(category || '').trim().slice(0, 120);
    if (value.length < 2) return NextResponse.json({ error: 'La categoria deve contenere almeno 2 caratteri.' }, { status: 400 });
    const db = getAdminSupabase();
    const { error } = await db.from('players').update({ category: value, category_ready: true }).eq('id', me.id).eq('room_code', code);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e: any) { return NextResponse.json({ error: e.message || 'Errore del server.' }, { status: 500 }); }
}
