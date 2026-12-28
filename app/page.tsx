"use client";

import { useCallback, useEffect, useState } from 'react';

type Character = { id: number; name: string; image: string; anime: string };
type Session = { code: string; playerId: string; token: string };
type Player = { id: string; name: string; seat: number; category_ready: boolean; rematch: 'rigioca' | 'esci' | null };
type Event = { id: number; player_id: string; player_name: string; character: Character | null; accepted: boolean; created_at: string; proposal_type?: 'character' | 'category'; category_guess?: string | null };
type Proposal = { id: string; proposer_id: string; responder_id: string; proposal_type?: 'character' | 'category'; character: Character | null; category_guess?: string | null; created_at: string };
type State = { room: { code: string; status: string; current_turn_seat: number } | null; players: Player[]; events: Event[]; pendingProposal: Proposal | null; me: { id: string; name: string; seat: number; categoryReady: boolean } };

const SESSION_KEY = 'anime-tower-session';

export default function Home() {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [session, setSession] = useState<Session | null>(null);
  const [game, setGame] = useState<State | null>(null);
  const [message, setMessage] = useState('Crea una stanza oppure inserisci un codice per unirti a una partita.');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [categoryGuess, setCategoryGuess] = useState('');
  const [proposalMode, setProposalMode] = useState<'character' | 'category'>('character');
  const [results, setResults] = useState<Character[]>([]);
  const [searching, setSearching] = useState(false);

  const api = useCallback(async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json');
    if (session?.token) headers.set('x-player-token', session.token);
    const response = await fetch(url, { ...init, headers, cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Si è verificato un errore.');
    return data;
  }, [session]);

  const refresh = useCallback(async (current: Session) => {
    const headers = { 'x-player-token': current.token };
    const response = await fetch(`/api/rooms/${current.code}/state`, { headers, cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Impossibile aggiornare la stanza.');
    setGame(data);
  }, []);

  useEffect(() => {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) {
      try { const saved = JSON.parse(raw) as Session; setSession(saved); setCode(saved.code); }
      catch { localStorage.removeItem(SESSION_KEY); }
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    const tick = async () => { try { await refresh(session); } catch (e: any) { if (alive) setMessage(e.message); } };
    tick();
    const timer = window.setInterval(tick, 2500);
    return () => { alive = false; window.clearInterval(timer); };
  }, [session, refresh]);

  // A nuova partita (o nuova stanza) pulisce i campi di quella precedente.
  useEffect(() => {
    if (game?.room?.status === 'finished') return;
    setResults([]); setQuery(''); setCategoryGuess(''); setProposalMode('character');
  }, [game?.room?.status]);

  async function rematch(choice: 'rigioca' | 'esci') {
    if (!session) return;
    try {
      const data = await api(`/api/rooms/${session.code}/rematch`, { method: 'POST', body: JSON.stringify({ choice }) });
      if (choice === 'esci') { leave(); return; }
      setMessage(data.reset ? 'Nuova partita: scegli la tua categoria segreta.' : 'In attesa che anche l’avversario scelga Rigioca.');
      await refresh(session);
    } catch (e: any) { if (choice === 'esci') leave(); else setMessage(e.message); }
  }

  async function enter(action: 'create' | 'join') {
    try {
      const data = await fetch('/api/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, name, code }) }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error); return d; });
      const next = { code: data.code, playerId: data.playerId, token: data.token } as Session;
      localStorage.setItem(SESSION_KEY, JSON.stringify(next)); setSession(next); setCode(next.code);
      setMessage(action === 'create' ? 'Stanza creata! Condividi il codice con il tuo amico.' : 'Sei entrato nella stanza!');
    } catch (e: any) { setMessage(e.message); }
  }

  async function saveCategory() {
    if (!session || category.trim().length < 2) return;
    try { await api(`/api/rooms/${session.code}/category`, { method: 'POST', body: JSON.stringify({ category }) }); setCategory(''); setMessage('Categoria salvata in modo privato.'); await refresh(session); }
    catch (e: any) { setMessage(e.message); }
  }

  async function searchCharacters() {
    if (query.trim().length < 2) return;
    setSearching(true);
    try { const response = await fetch(`/api/characters?q=${encodeURIComponent(query.trim())}`); const data = await response.json(); setResults(data.results || []); if (data.error) setMessage(data.error); }
    catch { setMessage('Impossibile completare la ricerca.'); }
    finally { setSearching(false); }
  }

  async function propose(character: Character) {
    if (!session) return;
    try {
      await api(`/api/rooms/${session.code}/proposal`, { method: 'POST', body: JSON.stringify({ proposalType: 'character', character }) });
      setMessage(`Hai proposto ${character.name}. Ora deve rispondere l’avversario.`);
      await refresh(session);
    } catch (e: any) { setMessage(e.message); }
  }

  async function guessCategory() {
    if (!session || categoryGuess.trim().length < 2) return;
    try {
      await api(`/api/rooms/${session.code}/proposal`, { method: 'POST', body: JSON.stringify({ proposalType: 'category', categoryGuess: categoryGuess.trim() }) });
      setMessage('Hai proposto la tua categoria. Ora deve rispondere l’avversario.');
      setCategoryGuess('');
      await refresh(session);
    } catch (e: any) { setMessage(e.message); }
  }

  async function respond(accepted: boolean) {
    if (!session) return;
    try {
      const wasCategory = pending?.proposal_type === 'category';
      await api(`/api/rooms/${session.code}/respond`, { method: 'POST', body: JSON.stringify({ accepted }) });
      setMessage(wasCategory ? (accepted ? 'Hai confermato la categoria: l’avversario ha vinto la partita.' : 'Categoria rifiutata. Il turno passa a te.') : (accepted ? 'Personaggio accettato. Il turno passa a te.' : 'Personaggio rifiutato. Il turno passa a te.'));
      await refresh(session);
    } catch (e: any) { setMessage(e.message); }
  }

  function leave() { localStorage.removeItem(SESSION_KEY); setSession(null); setGame(null); setResults([]); setMessage('Sei uscito dalla stanza su questo dispositivo.'); }

  const players = game?.players || [];
  const bothReady = players.length === 2 && players.every(p => p.category_ready);
  const myPlayer = players.find(p => p.id === game?.me.id);
  const otherPlayer = players.find(p => p.id !== game?.me.id);
  const myTeam = (game?.events || []).filter(e => e.player_id === game?.me.id && e.accepted && e.proposal_type !== 'category');
  const myTurn = !!game?.room && game.room.current_turn_seat === game.me.seat;
  const pending = game?.pendingProposal || null;
  const iMustRespond = !!pending && pending.responder_id === game?.me.id;
  const finished = game?.room?.status === 'finished';
  const winningGuess = (game?.events || []).find(e => e.proposal_type === 'category' && e.accepted);
  const winnerName = winningGuess ? (players.find(p => p.id === winningGuess.player_id)?.name || winningGuess.player_name) : null;

  const iWon = !!winningGuess && winningGuess.player_id === game?.me.id;
  const iWantReplay = myPlayer?.rematch === 'rigioca';
  const opponentLeft = otherPlayer?.rematch === 'esci';

  return <main className="shell">
    {session && finished && winningGuess && <div className="overlay">
      <div className="panel result" role="dialog" aria-modal="true" aria-labelledby="result-title">
        <img src={iWon ? '/vittoria.webp' : '/sconfitta.webp'} alt="" />
        <h2 id="result-title">{winnerName} ha vinto!</h2>
        <p className="muted" aria-live="polite">{opponentLeft ? `${otherPlayer?.name} è uscito dalla stanza.`
          : iWantReplay ? `In attesa di ${otherPlayer?.name}...`
          : otherPlayer?.rematch === 'rigioca' ? `${otherPlayer.name} vuole rigiocare!`
          : iWon ? 'Hai indovinato la categoria.' : 'Hanno indovinato la tua categoria. Rivincita?'}</p>
        <div className="result-actions">
          <button className="btn" onClick={()=>rematch('rigioca')} disabled={iWantReplay || opponentLeft}>Rigioca</button>
          <button className="btn secondary" onClick={()=>rematch('esci')}>Esci</button>
        </div>
      </div>
    </div>}
    <img className="robin-decoration" src="/nico-robin.png" alt="" aria-hidden="true" />
    <header className="topbar"><div className="brand">ANIME<span> TOWER</span></div><div className="pill">BETA · 1 VS 1</div></header>
    {!session ? <>
      <section className="hero"><div className="eyebrow">Anime party game · Multiplayer</div><h1>Build your <em>team.</em></h1><p className="sub">Indovina la categoria segreta del tuo avversario. Un personaggio alla volta, una risposta alla volta.</p></section>
      <section className="homegrid">
        <div className="panel"><h2>Crea una partita</h2><p className="muted">Apri una stanza privata e invita un amico su Discord.</p><input className="field" placeholder="Il tuo nickname" value={name} onChange={e=>setName(e.target.value)} maxLength={24}/><button className="btn full" onClick={()=>enter('create')}>Crea stanza</button></div>
        <div className="panel"><h2>Unisciti alla partita</h2><p className="muted">Hai già ricevuto un codice? Inseriscilo qui.</p><input className="field" placeholder="Il tuo nickname" value={name} onChange={e=>setName(e.target.value)} maxLength={24}/><input className="field" placeholder="Es. A1B2-C3D4" value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/><button className="btn secondary full" onClick={()=>enter('join')}>Entra nella stanza</button></div>
      </section><div className="status">{message}</div>
    </> : <>
      <section className="hero" style={{paddingBottom:24}}><div className="eyebrow">Stanza privata</div><h1 style={{fontSize:48}}>La tua <em>torre.</em></h1><p className="sub">Codice stanza: <strong>{session.code}</strong> <button className="textbtn" onClick={()=>navigator.clipboard.writeText(session.code)}>Copia</button></p></section>
      <div className="panel"><div className="roomhead"><div><h2>Giocatori</h2><p className="muted">Condividi il codice con il tuo avversario.</p></div><div className="pill">{players.length}/2 ONLINE</div></div>
        <div className="players">{[1,2].map(seat=>{const p=players.find(x=>x.seat===seat); return <div className="player" key={seat}><strong>{p?.name ?? 'In attesa...'}</strong><span className="muted">{p ? <><i className="dot"/>{p.category_ready ? 'Categoria impostata' : 'Connesso'}</> : 'In attesa del secondo giocatore'}</span></div>})}</div>
        {!myPlayer?.category_ready ? <div style={{maxWidth:600}}><h2>Scegli la categoria segreta</h2><p className="muted">Scrivi la categoria che il tuo avversario dovrà indovinare. Non verrà inviata al suo browser.</p><input className="field" placeholder="Es. Personaggi che possono volare" value={category} onChange={e=>setCategory(e.target.value)} maxLength={120}/><button className="btn full" onClick={saveCategory}>Conferma categoria</button></div> : <div className="status">Categoria impostata. {bothReady ? 'Entrambi siete pronti!' : 'In attesa della categoria dell’avversario.'}</div>}
      </div>
      {bothReady && <div className="panel" style={{marginTop:18}}>
        <h2>{finished ? 'Partita conclusa' : pending ? 'Proposta in attesa' : myTurn ? 'È il tuo turno' : 'Turno dell’avversario'}</h2>
        {finished ? <p className="muted">{winnerName ? `${winnerName} ha indovinato la categoria e vinto la partita!` : 'La partita è terminata.'}</p> : pending ? <>
          <p className="muted">{players.find(p=>p.id===pending.proposer_id)?.name || 'Un giocatore'} propone:</p>
          {pending.proposal_type === 'category' ? <div className="guess-card"><strong>Categoria: {pending.category_guess}</strong></div> : pending.character ? <div className="proposal-character"><img src={pending.character.image} alt={pending.character.name}/><div><strong>{pending.character.name}</strong><small>{pending.character.anime || 'Anime non indicato'}</small></div></div> : null}
          {iMustRespond ? <div className="actions"><button className="btn" onClick={()=>respond(true)}>Accetta</button><button className="btn secondary" onClick={()=>respond(false)}>Rifiuta</button></div> : <p className="muted">In attesa che l’avversario risponda.</p>}
        </> : <p className="muted">{myTurn ? 'Scegli se proporre un personaggio o tentare di indovinare la categoria.' : 'Attendi che l’avversario faccia la sua proposta.'}</p>}
      </div>}
      {bothReady && <section className="gamegrid" style={{marginTop:18}}><div className="panel"><h2>La tua mossa</h2><p className="muted">{myTurn && !pending && !finished ? 'Scegli come giocare in questo turno.' : 'Le mosse saranno disponibili quando sarà il tuo turno.'}</p><div className="mode-switch"><button className={proposalMode==='character'?'mode active':'mode'} onClick={()=>setProposalMode('character')} disabled={!myTurn || !!pending || finished}>Proponi personaggio</button><button className={proposalMode==='category'?'mode active':'mode'} onClick={()=>setProposalMode('category')} disabled={!myTurn || !!pending || finished}>Indovina categoria</button></div>{proposalMode==='character' ? <><h2>Cerca un personaggio</h2><p className="muted">L'avversario potrà accettare o rifiutare la proposta.</p><div className="searchrow"><input className="field" placeholder="Es. Yor Forger" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>e.key==='Enter'&&searchCharacters()}/><button className="btn" onClick={searchCharacters} disabled={searching || !myTurn || !!pending || finished}>{searching?'...':'Cerca'}</button></div><div className="results">{results.map(c=><div className="character" key={c.id}><img src={c.image} alt={c.name}/><div className="info"><strong>{c.name}</strong><small>{c.anime || 'Anime non indicato'}</small><div className="actions"><button disabled={!myTurn || !!pending || finished} onClick={()=>propose(c)}>Proponi</button></div></div></div>)}</div></> : <><h2>Qual è la categoria segreta?</h2><p className="muted">Scrivi la categoria che pensi abbia scelto il tuo avversario. Se confermata, vinci la partita.</p><input className="field" placeholder="Es. Personaggi che usano la magia" value={categoryGuess} onChange={e=>setCategoryGuess(e.target.value)} maxLength={120} disabled={!myTurn || !!pending || finished}/><button className="btn full" onClick={guessCategory} disabled={!myTurn || !!pending || finished || categoryGuess.trim().length<2}>Proponi categoria</button></>}</div>
        <aside className="panel"><h2>La tua squadra</h2><p className="muted">{myTeam.length} personaggi accettati.</p><div className="list">{myTeam.map(e=><div className="listitem" key={e.id}><img src={e.character?.image || ''} alt=""/><div><span>{e.character?.name || 'Personaggio'}</span><small>{e.character?.anime || ''}</small></div></div>)}</div><h2 style={{marginTop:26}}>Cronologia</h2><div className="list">{(game?.events || []).slice().reverse().map(e=><div className="listitem" key={e.id}>{e.character?.image ? <img src={e.character.image} alt=""/> : <div className="history-icon">?</div>}<div><span>{e.proposal_type==='category' ? `Categoria: ${e.category_guess}` : e.character?.name || 'Personaggio'}</span><small>{e.accepted?'Accettato':'Rifiutato'} · {e.player_name}</small></div></div>)}</div></aside></section>}
      {otherPlayer && <p className="muted" style={{textAlign:'center'}}>Stai giocando con {otherPlayer.name}.</p>}
      <div className="status">{message} <button className="textbtn" onClick={leave}>Esci dalla stanza</button></div>
    </>}
    <footer className="note" style={{padding:'34px 0'}}>ANIME TOWER · Made for anime fans</footer>
  </main>;
}
