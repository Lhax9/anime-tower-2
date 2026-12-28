import { NextRequest, NextResponse } from 'next/server';
const query = `query ($search: String) { Page(page: 1, perPage: 12) { characters(search: $search, sort: SEARCH_MATCH) { id name { full } image { large } media(perPage: 2, sort: POPULARITY_DESC) { nodes { title { romaji english } } } } } }`;
export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams.get('q')?.trim();
  if (!search || search.length < 2) return NextResponse.json({ results: [] });
  try {
    const response = await fetch('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query, variables: { search } }), next: { revalidate: 3600 } });
    if (!response.ok) return NextResponse.json({ error: 'Servizio di ricerca momentaneamente non disponibile.' }, { status: 502 });
    const data = await response.json();
    const chars = data?.data?.Page?.characters ?? [];
    return NextResponse.json({ results: chars.map((c: any) => ({ id: c.id, name: c.name?.full ?? 'Sconosciuto', image: c.image?.large ?? '', anime: (c.media?.nodes ?? []).map((m: any) => m.title?.english || m.title?.romaji).filter(Boolean).join(' · ') })) });
  } catch { return NextResponse.json({ error: 'Errore durante la ricerca.' }, { status: 500 }); }
}
