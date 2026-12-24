import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

type Role = 'admin' | 'participant';
type User = { id: string; name: string; provider: string };
type Trip = { id: string; title: string; destination: string; start_date: string; end_date: string; description: string; role: Role; participant_count: number };
type Participant = { id: string; person_id: string; display_name: string; role: Role; arrival_date: string | null; departure_date: string | null; has_login: number };
type Detail = Trip & { participants: Participant[] };
type TripForm = { title: string; destination: string; start_date: string; end_date: string; description: string };
const emptyTrip: TripForm = { title: '', destination: '', start_date: '', end_date: '', description: '' };
const icon = (name: string, size = 20) => {
  const paths: Record<string, React.ReactNode> = {
    compass: <><circle cx="12" cy="12" r="9"/><path d="m15.7 8.3-3 7.4-4.4-4.4 7.4-3Z"/></>,
    suitcase: <><rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18M9 11v4m6-4v4"/></>,
    people: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 5"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    arrow: <path d="M5 12h14m-6-6 6 6-6 6"/>,
    plane: <><path d="M21 3 9.5 14.5M21 3l-7 18-3.8-7.2L3 10l18-7Z"/></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    hotel: <><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h2m4 0h2M8 11h2m4 0h2M9 21v-5h6v5"/></>,
    back: <path d="m14 5-7 7 7 7M7 12h14"/>,
    chevron: <path d="m9 18 6-6-6-6"/>,
    close: <path d="M6 6l12 12M18 6 6 18"/>,
    edit: <><path d="m4 20 4-.8L20 7.3 16.7 4 4.8 15.9 4 20Z"/></>,
    logout: <><path d="M10 4H5v16h5M14 7l5 5-5 5m-12-5h12"/></>,
    shield: <><path d="m12 2 8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6l8-4Z"/><path d="m9 12 2 2 4-4"/></>,
    spark: <path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/>,
    trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6"/></>
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
};
const displayDate = (v?: string | null) => v ? new Intl.DateTimeFormat('de-CH', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${v}T12:00:00Z`)) : 'Offen';
const shortDate = (v?: string | null) => v ? new Intl.DateTimeFormat('de-CH', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(new Date(`${v}T12:00:00Z`)) : 'Offen';
function dateSpan(start: string, end: string) { return `${shortDate(start)} – ${displayDate(end)}`; }
function initials(name: string) { return name.split(/\s+/).slice(0, 2).map(v => v[0]).join('').toUpperCase() || '??'; }
const colors = ['#dceee6', '#f6ead5', '#e1eafb', '#f4e1e0', '#e7e2f4'];
async function api<T>(path: string, options: RequestInit = {}, testUser?: string): Promise<T> {
  const resp = await fetch(`/api${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(testUser ? { 'x-dev-user': testUser } : {}), ...options.headers } });
  const body = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(body.error || `Fehler ${resp.status}`);
  return body as T;
}
function App() {
  const [dev, setDev] = useState(false);
  const [testUser, setTestUser] = useState('daniel');
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [dialog, setDialog] = useState<'trip' | 'edit-trip' | 'person' | 'edit-person' | null>(null);
  const [tripForm, setTripForm] = useState<TripForm>(emptyTrip);
  const [personForm, setPersonForm] = useState({ id: '', display_name: '', arrival_date: '', departure_date: '', role: 'participant' as Role });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'overview' | 'participants' | 'flights' | 'hotels' | 'timeline'>('overview');
  const refresh = async (id: string | null, testIdentity: string | undefined) => {
    const list = await api<Trip[]>('/trips', {}, testIdentity);
    setTrips(list);
    if (id) { try { setDetail(await api<Detail>(`/trips/${id}`, {}, testIdentity)); } catch { setSelectedId(null); setDetail(null); } }
  };
  useEffect(() => { fetch('/api/dev-mode').then(r => { if (r.ok) setDev(true); }).catch(() => {}); }, []);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(''); setSelectedId(null); setDetail(null);
    (async () => {
      try {
        const identity = await api<User>('/me', {}, dev ? testUser : undefined);
        if (cancelled) return;
        setUser(identity);
        await refresh(null, dev ? testUser : undefined);
      } catch (e) { if (!cancelled) { setUser(null); if ((e as Error).message !== 'Bitte zuerst anmelden.') setError((e as Error).message); } }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [dev, testUser]);
  const identity = dev ? testUser : undefined;
  async function openTrip(id: string) {
    setSelectedId(id); setTab('overview'); setError('');
    try { setDetail(await api<Detail>(`/trips/${id}`, {}, identity)); }
    catch (e) { setError((e as Error).message); }
  }
  async function perform(fn: () => Promise<void>) {
    setError(''); setNotice(''); setSaving(true);
    try { await fn(); setDialog(null); }
    catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  }
  const addTrip = (e: React.FormEvent) => { e.preventDefault(); perform(async () => {
    const result = await api<{ id: string }>('/trips', { method: 'POST', body: JSON.stringify(tripForm) }, identity);
    setTripForm(emptyTrip); setNotice('Reise erfolgreich erstellt.');
    await refresh(null, identity); await openTrip(result.id);
  }); };
  const updateTrip = (e: React.FormEvent) => { e.preventDefault(); if (!selectedId) return; perform(async () => {
    await api(`/trips/${selectedId}`, { method: 'PATCH', body: JSON.stringify(tripForm) }, identity);
    setNotice('Reise aktualisiert.'); await refresh(selectedId, identity);
  }); };
  const deleteTrip = () => {
    if (!selectedId || !window.confirm('Diese Reise und ihre Zuweisungen endgültig löschen?')) return;
    perform(async () => { await api(`/trips/${selectedId}`, { method: 'DELETE' }, identity);
      setSelectedId(null); setDetail(null); setNotice('Reise gelöscht.'); await refresh(null, identity);
    });
  };
  const savePerson = (e: React.FormEvent) => { e.preventDefault(); if (!selectedId) return; perform(async () => {
    const edit = dialog === 'edit-person';
    await api(`/trips/${selectedId}/participants${edit ? `/${personForm.id}` : ''}`,
      { method: edit ? 'PATCH' : 'POST', body: JSON.stringify({ display_name: personForm.display_name, arrival_date: personForm.arrival_date || null, departure_date: personForm.departure_date || null, ...(edit ? { role: personForm.role } : {}) }) }, identity);
    setNotice(edit ? 'Teilnehmer aktualisiert.' : 'Person zur Reise hinzugefügt.');
    await refresh(selectedId, identity);
  }); };
  function editPerson(p: Participant) { setPersonForm({ id: p.id, display_name: p.display_name, role: p.role, arrival_date: p.arrival_date || '', departure_date: p.departure_date || '' }); setDialog('edit-person'); setError(''); }
  function deletePerson(p: Participant) {
    if (!selectedId || !window.confirm(`${p.display_name} aus dieser Reise entfernen?`)) return;
    perform(async () => { await api(`/trips/${selectedId}/participants/${p.id}`, { method: 'DELETE' }, identity); setNotice('Person entfernt.'); await refresh(selectedId, identity); });
  }
  const nextTrip = useMemo(() => trips.filter(t => t.end_date >= new Date().toISOString().slice(0,10)).sort((a,b) => a.start_date.localeCompare(b.start_date))[0], [trips]);
  const admin = detail?.role === 'admin';
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">{icon('compass', 25)}</div><div><strong>reise<span>planer.</span></strong><small>GEMEINSAM UNTERWEGS</small></div></div>
      <div className="nav-label">MENÜ</div>
      <button className={`nav-item ${!selectedId ? 'active' : ''}`} onClick={() => { setSelectedId(null); setDetail(null); setError(''); }}>{icon('suitcase')} Meine Reisen</button>
      <button className={`nav-item ${selectedId ? 'active' : ''}`} onClick={() => { if (selectedId) setTab('overview'); }} disabled={!selectedId}>{icon('calendar')} Reiseplanung</button>
      <div className="sidebar-note"><div className="note-icon">{icon('spark', 19)}</div><strong>Die Vorfreude beginnt hier.</strong><p>Organisiere Reisen und Personen an einem Ort. Ganz ohne Excel-Chaos.</p></div>
      <div className="sidebar-bottom"><span className="avatar mini">{user ? initials(user.name) : '?'}</span><div><strong>{user?.name || 'Gast'}</strong><small>{dev ? 'Lokale Vorschau' : (user ? 'Angemeldet' : 'Nicht angemeldet')}</small></div></div>
    </aside>
    <div className="workspace"><header className="topbar"><div className="breadcrumb">ÜBERSICHT <span>/</span> {selectedId ? 'REISEDETAILS' : 'MEINE REISEN'}</div><div className="toolbar">{dev && <label className="dev-select">Testkonto <select value={testUser} onChange={e => setTestUser(e.target.value)}><option value="daniel">Daniel</option><option value="rainer">Rainer</option></select></label>}{user && !dev && <a className="logout" href="/.auth/logout">{icon('logout', 18)} Abmelden</a>}<div className="top-avatar">{user ? initials(user.name) : '?'}</div></div></header>
      <main className="main">
        {error && <div role="alert" className="alert error">{error}<button onClick={() => setError('')} aria-label="Fehler ausblenden">{icon('close', 16)}</button></div>}
        {notice && <div role="status" className="alert success">{notice}<button onClick={() => setNotice('')} aria-label="Hinweis ausblenden">{icon('close', 16)}</button></div>}
        {loading ? <div className="center-state">Reisen werden geladen …</div> : !user ?
          <div className="login-panel"><div className="login-art">{icon('compass', 54)}</div><div className="eyebrow">WILLKOMMEN BEIM REISEPLANER</div><h1>Zusammen weg.<br/><em>Alles im Blick.</em></h1><p>Melde Dich an, um Deine Reisen sicher zu planen und mit anderen zu organisieren.</p><div className="login-actions"><a href="/.auth/login/aad">Mit Microsoft anmelden {icon('arrow', 17)}</a>{import.meta.env.VITE_GOOGLE_AUTH_ENABLED === 'true' && <a href="/.auth/login/google">Mit Google anmelden {icon('arrow', 17)}</a>}</div><small>Google- und Apple-Login werden nach Einrichtung ihrer Anbieter ergänzt. Personen ohne Login können bereits erfasst werden.</small></div>
        : selectedId ? <>
            <button className="back-link" onClick={() => { setSelectedId(null); setDetail(null); setError(''); }}>{icon('back', 17)} Alle Reisen</button>
            {detail ? <><div className="detail-head"><div><div className="eyebrow">DEINE REISE <span className="eyebrow-dot">✦</span></div><h1>{detail.title}</h1><p className="subtitle">{icon('pin', 17)} {detail.destination} <span className="sep">·</span> {icon('calendar', 16)} {dateSpan(detail.start_date, detail.end_date)}</p></div><div className="detail-tools"><span className="role-pill">{icon(detail.role === 'admin' ? 'shield' : 'people', 16)} {detail.role === 'admin' ? 'Administrator' : 'Teilnehmer'}</span>{admin && <><button title="Reise bearbeiten" className="outline-button" onClick={() => { setTripForm({ title: detail.title, destination: detail.destination, start_date: detail.start_date, end_date: detail.end_date, description: detail.description }); setDialog('edit-trip'); }}>{icon('edit', 17)} Bearbeiten</button><button title="Reise löschen" className="outline-button danger" onClick={deleteTrip}>{icon('trash', 17)}</button></>}</div></div>
            <div className="tabbar">{([['overview','Übersicht'],['participants','Teilnehmer'],['flights','Flüge'],['hotels','Unterkünfte'],['timeline','Zeitachse']] as const).map(([key,label]) => <button key={key} className={tab === key ? 'selected' : ''} onClick={() => setTab(key)}>{label}</button>)}</div>
            {tab === 'overview' || tab === 'participants' ? <>
              {tab === 'overview' && <div className="stat-grid"><div className="stat"><span className="stat-icon sage">{icon('people', 21)}</span><span>TEILNEHMER</span><strong>{detail.participants.length.toString().padStart(2, '0')}</strong><small>Personen auf dieser Reise</small></div><div className="stat"><span className="stat-icon sand">{icon('calendar', 21)}</span><span>REISEZEITRAUM</span><strong>{Math.round((Date.parse(detail.end_date) - Date.parse(detail.start_date))/86400000)+1} <i>Tage</i></strong><small>{dateSpan(detail.start_date, detail.end_date)}</small></div><div className="stat"><span className="stat-icon blue">{icon('shield', 21)}</span><span>DEINE ROLLE</span><strong className="stat-word">{admin ? 'Admin' : 'Teilnehmer'}</strong><small>{admin ? 'Du verwaltest diese Reise' : 'Du kannst diese Reise ansehen'}</small></div></div>}
              <section className="panel people-panel"><div className="panel-heading"><div><div className="eyebrow">DIE REISEGRUPPE</div><h2>Teilnehmer <span className="count">{detail.participants.length}</span></h2><p>Alle, die gemeinsam mitreisen – mit oder ohne Login.</p></div>{admin && <button className="primary" onClick={() => { setPersonForm({ id: '', display_name: '', arrival_date: '', departure_date: '', role: 'participant' }); setDialog('person'); setError(''); }}>{icon('plus', 18)} Person hinzufügen</button>}</div><div className="table-wrap"><table><thead><tr><th>PERSON</th><th>ANREISE</th><th>ABREISE</th><th>ROLLE</th><th>STATUS</th>{admin && <th>AKTION</th>}</tr></thead><tbody>{detail.participants.map((p,i) => <tr key={p.id}><td><div className="person-cell"><span className="avatar" style={{background: colors[i % colors.length]}}>{initials(p.display_name)}</span><b>{p.display_name}</b></div></td><td>{p.arrival_date ? displayDate(p.arrival_date) : '–'}</td><td>{p.departure_date ? displayDate(p.departure_date) : '–'}</td><td><span className={`badge ${p.role === 'admin' ? 'badge-admin' : ''}`}>{p.role === 'admin' ? 'Admin' : 'Teilnehmer'}</span></td><td><span className="status-dot"/>{p.has_login ? 'Mit Login' : 'Ohne Login'}</td>{admin && <td><div className="row-buttons"><button title="Bearbeiten" aria-label={`${p.display_name} bearbeiten`} onClick={() => editPerson(p)}>{icon('edit', 17)}</button><button title="Entfernen" aria-label={`${p.display_name} entfernen`} onClick={() => deletePerson(p)}>{icon('trash', 16)}</button></div></td>}</tr>)}</tbody></table></div></section>
            </> : <section className="coming-soon"><div className="coming-icon">{icon(tab === 'flights' ? 'plane' : tab === 'hotels' ? 'hotel' : 'calendar', 33)}</div><div className="eyebrow">IN VORBEREITUNG</div><h2>{tab === 'flights' ? 'Flüge verwalten' : tab === 'hotels' ? 'Unterkünfte organisieren' : 'Wer ist wann wo?'}</h2><p>{tab === 'flights' ? 'Mehrere Flugsegmente mit individueller Passagierzuordnung folgen in Phase 2.' : tab === 'hotels' ? 'Personenbezogene Hotelaufenthalte folgen in Phase 2.' : 'Personen als Zeilen und Reisetage als Spalten – die Zeitachse folgt in Phase 3.'}</p></section>}
            </> : <div className="center-state">Reise wird geladen …</div>}
          </> : <>
            <div className="page-heading"><div><div className="eyebrow">DEIN PERSÖNLICHER REISEPLANER <span className="eyebrow-dot">✦</span></div><h1>Hallo, {user.name.split(' ')[0]} <span className="wave">✳</span></h1><p className="subtitle">Wohin geht die nächste Reise? Hier behältst Du alles im Blick.</p></div><button className="primary" onClick={() => { setTripForm(emptyTrip); setDialog('trip'); setError(''); }}>{icon('plus', 19)} Neue Reise planen</button></div>
            <div className="hero"><div className="hero-copy"><span className="hero-tag">✦ &nbsp; GEMEINSAM MEHR ERLEBEN</span><h2>Die besten Geschichten<br/>beginnen <em>unterwegs.</em></h2><p>Von der ersten Idee bis zur Ankunft – plane Deine Gruppenreisen ganz entspannt an einem Ort.</p><button className="hero-button" onClick={() => { setTripForm(emptyTrip); setDialog('trip'); }}>Reise erstellen {icon('arrow', 17)}</button></div><div className="hero-visual"><div className="sun"/><div className="mountain mountain-back"/><div className="mountain mountain-front"/><div className="hero-road"/><span className="hero-pin">{icon('pin', 28)}</span></div></div>
            <div className="stats-overview"><div><span className="stat-icon sage">{icon('suitcase', 22)}</span><span><small>MEINE REISEN</small><strong>{trips.length.toString().padStart(2,'0')}</strong></span></div><div><span className="stat-icon sand">{icon('calendar', 22)}</span><span><small>NÄCHSTE REISE</small><strong className="metric-small">{nextTrip ? shortDate(nextTrip.start_date) : 'Noch offen'}</strong></span></div><div><span className="stat-icon blue">{icon('people', 22)}</span><span><small>REISEN ALS ADMIN</small><strong>{trips.filter(t => t.role === 'admin').length.toString().padStart(2,'0')}</strong></span></div></div>
            <div className="section-heading"><div><div className="eyebrow">ALLES AUF EINEN BLICK</div><h2>Meine Reisen <span className="count">{trips.length}</span></h2></div></div>
            {trips.length ? <div className="trip-grid">{trips.map((t, i) => <button key={t.id} className="trip-card" onClick={() => openTrip(t.id)}><div className={`trip-picture picture-${i % 4}`}><span className="location-label">{icon('pin', 14)} {t.destination}</span><span className="picture-landscape"><i/><b/></span></div><div className="trip-content"><div className="trip-date">{icon('calendar', 15)} {dateSpan(t.start_date, t.end_date)}</div><h3>{t.title}</h3><div className="trip-bottom"><span>{icon('people', 16)} {t.participant_count} {t.participant_count === 1 ? 'Person' : 'Personen'}</span><span className="card-arrow">{icon('arrow', 19)}</span></div></div></button>)}</div> : <div className="empty"><div className="empty-symbol">{icon('compass', 38)}</div><h3>Hier startet Dein nächstes Abenteuer</h3><p>Du hast noch keine Reisen. Erstelle Deine erste Reise und füge danach die Mitreisenden hinzu.</p><button className="primary" onClick={() => setDialog('trip')}>{icon('plus', 18)} Erste Reise erstellen</button></div>}
          </>}
      </main><footer className="footer"><span>reiseplaner. · Made for moments, not spreadsheets.</span><span>MVP v0.1</span></footer></div>
    {dialog && <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget && !saving) { setDialog(null); setError(''); } }}><div className="dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="dialog-head"><div><div className="eyebrow">{(dialog === 'trip' || dialog === 'edit-trip') ? 'ABENTEUER STARTEN' : 'REISEGRUPPE'}</div><h2 id="modal-title">{dialog === 'trip' ? 'Neue Reise planen' : dialog === 'edit-trip' ? 'Reise bearbeiten' : dialog === 'person' ? 'Person hinzufügen' : 'Teilnehmer bearbeiten'}</h2></div><button className="icon-button" aria-label="Schliessen" onClick={() => { setDialog(null); setError(''); }}>{icon('close', 20)}</button></div>{error && <div className="alert error">{error}</div>}
      {(dialog === 'trip' || dialog === 'edit-trip') ? <form onSubmit={dialog === 'trip' ? addTrip : updateTrip}><label>Reisename<input required maxLength={150} placeholder="z. B. Segeltörn Kroatien" value={tripForm.title} onChange={e => setTripForm({...tripForm,title:e.target.value})}/></label><label>Reiseziel<input required maxLength={150} placeholder="z. B. Split, Kroatien" value={tripForm.destination} onChange={e => setTripForm({...tripForm,destination:e.target.value})}/></label><div className="field-row"><label>Reisebeginn<input required type="date" value={tripForm.start_date} onChange={e => setTripForm({...tripForm,start_date:e.target.value})}/></label><label>Reiseende<input required type="date" min={tripForm.start_date} value={tripForm.end_date} onChange={e => setTripForm({...tripForm,end_date:e.target.value})}/></label></div><label>Beschreibung <small>(optional)</small><textarea rows={3} placeholder="Worum geht’s auf dieser Reise?" maxLength={1200} value={tripForm.description} onChange={e => setTripForm({...tripForm,description:e.target.value})}/></label><div className="form-foot"><span>{dialog === 'trip' ? 'Du wirst automatisch Administrator.' : 'Nur Administratoren können die Reise bearbeiten.'}</span><button className="primary" disabled={saving}>{saving ? 'Speichert …' : dialog === 'trip' ? 'Reise erstellen' : 'Änderungen speichern'} {icon('arrow', 17)}</button></div></form> : <form onSubmit={savePerson}><label>Vollständiger Name<input required maxLength={180} placeholder="Vorname Nachname" value={personForm.display_name} onChange={e => setPersonForm({...personForm,display_name:e.target.value})}/></label><div className="field-row"><label>Anreise <small>(optional)</small><input type="date" min={detail?.start_date} max={detail?.end_date} value={personForm.arrival_date} onChange={e => setPersonForm({...personForm,arrival_date:e.target.value})}/></label><label>Abreise <small>(optional)</small><input type="date" min={personForm.arrival_date || detail?.start_date} max={detail?.end_date} value={personForm.departure_date} onChange={e => setPersonForm({...personForm,departure_date:e.target.value})}/></label></div>{dialog === 'edit-person' && <label>Rolle<select value={personForm.role} onChange={e => setPersonForm({...personForm,role:e.target.value as Role})}><option value="participant">Teilnehmer</option><option value="admin">Administrator</option></select></label>}<div className="form-hint">{icon('shield', 17)} Personen benötigen kein Benutzerkonto. Ein Login kann später sicher verknüpft werden.</div><div className="form-foot"><span>Reisespezifische Angaben</span><button className="primary" disabled={saving}>{saving ? 'Speichert …' : dialog === 'edit-person' ? 'Änderungen speichern' : 'Person hinzufügen'} {icon('arrow', 17)}</button></div></form>}</div></div>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
