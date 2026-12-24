'use strict';
const crypto = require('node:crypto');
const { fromSwaHeader } = require('./identity');

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (msg) => { throw new HttpError(400, msg); };
const uuid = () => crypto.randomUUID();
const dateRe = /^\d{4}-\d{2}-\d{2}$/;
function date(value, field, optional = false) {
  if (optional && (value === null || value === '' || value === undefined)) return null;
  if (typeof value !== 'string' || !dateRe.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ||
      new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) bad(`${field}: ungültiges Datum`);
  return value;
}
function text(value, field, max = 150, required = true) {
  if (value == null && !required) return '';
  if (typeof value !== 'string' || (required && !value.trim()) || value.length > max) bad(`${field}: ungültiger Text`);
  return value.trim();
}
const equal = (value, allowed, field) => { if (!allowed.includes(value)) bad(`${field}: ungültiger Wert`); return value; };
function jsonResponse(status, body) { return { status, jsonBody: body, headers: { 'Cache-Control': 'no-store' } }; }
async function ensureAccount(db, identity) {
  const params = { provider: identity.provider, subject: identity.subject };
  const existing = await db.query('SELECT * FROM users WHERE identity_provider = @provider AND provider_subject = @subject', params);
  if (existing.length) return existing[0];
  // Identity creation is idempotent under concurrent first-page loads.
  return db.transaction(async (tx) => {
    const again = await tx.query('SELECT * FROM users WHERE identity_provider = @provider AND provider_subject = @subject', params);
    if (again.length) return again[0];
    const user = { id: uuid(), ...params, display_name: identity.name, created_at: new Date().toISOString() };
    await tx.execute('INSERT INTO users (id,identity_provider,provider_subject,display_name,created_at) VALUES (@id,@provider,@subject,@name,@created)', {
      id: user.id, ...params, name: user.display_name, created: user.created_at
    });
    return user;
  });
}
async function membership(db, tripId, userId, adminOnly = false) {
  const rows = await db.query(`SELECT tp.id, tp.role, tp.person_id FROM trip_participants tp
      JOIN persons p ON p.id = tp.person_id WHERE tp.trip_id = @trip AND p.user_id = @user`, { trip: tripId, user: userId });
  const role = rows[0];
  if (!role || (adminOnly && role.role !== 'admin')) throw new HttpError(403, 'Kein Zugriff auf diese Reise.');
  return role;
}
async function tripExists(db, id) {
  const rows = await db.query('SELECT * FROM trips WHERE id = @id', { id });
  if (!rows.length) throw new HttpError(404, 'Reise nicht gefunden.');
  return rows[0];
}
async function listParticipants(db, tripId) {
  return db.query(`SELECT tp.id, tp.trip_id, tp.person_id, tp.role, tp.arrival_date, tp.departure_date,
      p.display_name, CASE WHEN p.user_id IS NULL THEN 0 ELSE 1 END AS has_login
    FROM trip_participants tp JOIN persons p ON p.id = tp.person_id WHERE tp.trip_id = @trip ORDER BY p.display_name`, { trip: tripId });
}
async function handleRequest({ method, pathname, body, headers, db, identity: testingIdentity }) {
  const identity = testingIdentity || fromSwaHeader(headers);
  if (!identity) return jsonResponse(401, { error: 'Bitte zuerst anmelden.' });
  const account = await ensureAccount(db, identity);
  const route = pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '').split('/').filter(Boolean);
  try {
    if (route[0] === 'me' && route.length === 1 && method === 'GET') return jsonResponse(200, {
      id: account.id, name: account.display_name, provider: account.identity_provider
    });
    if (route[0] !== 'trips') throw new HttpError(404, 'Unbekannte API-Adresse.');
    if (route.length === 1 && method === 'GET') {
      const trips = await db.query(`SELECT t.id, t.title, t.destination, t.start_date, t.end_date, t.description,
          tp.role, (SELECT COUNT(*) FROM trip_participants x WHERE x.trip_id = t.id) AS participant_count
        FROM trips t JOIN trip_participants tp ON tp.trip_id = t.id JOIN persons p ON p.id = tp.person_id
        WHERE p.user_id = @user ORDER BY t.start_date DESC`, { user: account.id });
      return jsonResponse(200, trips);
    }
    if (route.length === 1 && method === 'POST') {
      const title = text(body?.title, 'Reisename');
      const destination = text(body?.destination, 'Reiseziel');
      const start = date(body?.start_date, 'Reisebeginn');
      const end = date(body?.end_date, 'Reiseende');
      if (start > end) bad('Reiseende liegt vor dem Reisebeginn.');
      const description = text(body?.description, 'Beschreibung', 1200, false);
      const id = uuid(); const participantId = uuid(); const now = new Date().toISOString();
      await db.transaction(async (tx) => {
        await tx.execute(`INSERT INTO trips (id,title,destination,start_date,end_date,description,created_by,created_at)
          VALUES (@id,@title,@destination,@start,@end,@description,@user,@now)`, {
          id, title, destination, start, end, description, user: account.id, now
        });
        let persons = await tx.query('SELECT id FROM persons WHERE user_id=@user', { user: account.id });
        const personId = persons.length ? persons[0].id : uuid();
        if (!persons.length) await tx.execute('INSERT INTO persons (id,user_id,display_name,created_at) VALUES (@id,@user,@name,@now)', {
          id: personId, user: account.id, name: account.display_name, now
        });
        await tx.execute(`INSERT INTO trip_participants (id,trip_id,person_id,role,arrival_date,departure_date,created_at)
          VALUES (@id,@trip,@person,@role,@start,@end,@now)`, {
          id: participantId, trip: id, person: personId, role: 'admin', start, end, now
        });
      });
      return jsonResponse(201, { id });
    }
    if (!/^[a-f0-9-]{36}$/i.test(route[1] || '')) throw new HttpError(404, 'Reise nicht gefunden.');
    const tripId = route[1];
    if (route.length === 2 && method === 'GET') {
      const role = await membership(db, tripId, account.id);
      const trip = await tripExists(db, tripId);
      return jsonResponse(200, { ...trip, role: role.role, participants: await listParticipants(db, tripId) });
    }
    if (route.length === 2 && method === 'DELETE') {
      await membership(db, tripId, account.id, true);
      await db.transaction(async (tx) => {
        await tx.execute('DELETE FROM flight_passengers WHERE flight_id IN (SELECT id FROM flights WHERE trip_id=@trip)', { trip: tripId });
        await tx.execute('DELETE FROM accommodation_stays WHERE accommodation_id IN (SELECT id FROM accommodations WHERE trip_id=@trip)', { trip: tripId });
        await tx.execute('DELETE FROM flights WHERE trip_id=@trip', { trip: tripId });
        await tx.execute('DELETE FROM accommodations WHERE trip_id=@trip', { trip: tripId });
        await tx.execute('DELETE FROM trip_participants WHERE trip_id=@trip', { trip: tripId });
        await tx.execute('DELETE FROM trips WHERE id=@trip', { trip: tripId });
      });
      return jsonResponse(200, { ok: true });
    }
    if (route.length === 2 && method === 'PATCH') {
      await membership(db, tripId, account.id, true);
      const existing = await tripExists(db, tripId);
      const title = text(body?.title ?? existing.title, 'Reisename');
      const destination = text(body?.destination ?? existing.destination, 'Reiseziel');
      const start = date(body?.start_date ?? existing.start_date, 'Reisebeginn');
      const end = date(body?.end_date ?? existing.end_date, 'Reiseende');
      if (start > end) bad('Reiseende liegt vor dem Reisebeginn.');
      const description = text(body?.description ?? existing.description, 'Beschreibung', 1200, false);
      const datesOutside = await db.query(`SELECT COUNT(*) AS count FROM trip_participants WHERE trip_id=@trip
        AND ((arrival_date IS NOT NULL AND (arrival_date < @start OR arrival_date > @end))
        OR (departure_date IS NOT NULL AND (departure_date < @start OR departure_date > @end)))`, { trip: tripId, start, end });
      if (Number(datesOutside[0].count) > 0) throw new HttpError(409, 'Teilnahmezeiten liegen ausserhalb des neuen Reisezeitraums.');
      await db.execute(`UPDATE trips SET title=@title,destination=@destination,start_date=@start,end_date=@end,
        description=@description WHERE id=@id`, { id: tripId, title, destination, start, end, description });
      return jsonResponse(200, { ok: true });
    }
    if (route[2] === 'participants') {
      if (route.length === 3 && method === 'GET') {
        await membership(db, tripId, account.id);
        return jsonResponse(200, await listParticipants(db, tripId));
      }
      if (route.length === 3 && method === 'POST') {
        await membership(db, tripId, account.id, true);
        const trip = await tripExists(db, tripId);
        const name = text(body?.display_name, 'Name', 180);
        const arrival = date(body?.arrival_date, 'Anreise', true);
        const departure = date(body?.departure_date, 'Abreise', true);
        if ((arrival && arrival < trip.start_date) || (departure && departure > trip.end_date) ||
            (arrival && arrival > trip.end_date) || (departure && departure < trip.start_date) ||
            (arrival && departure && arrival > departure)) bad('Teilnahmezeitraum liegt ausserhalb der Reise.');
        const id = uuid(); const personId = uuid(); const now = new Date().toISOString();
        await db.transaction(async (tx) => {
          await tx.execute('INSERT INTO persons (id,user_id,display_name,created_at) VALUES (@id,NULL,@name,@now)', {
            id: personId, name, now
          });
          await tx.execute(`INSERT INTO trip_participants (id,trip_id,person_id,role,arrival_date,departure_date,created_at)
            VALUES (@id,@trip,@person,@role,@arrival,@departure,@now)`, {
            id, trip: tripId, person: personId, role: 'participant', arrival, departure, now
          });
        });
        return jsonResponse(201, { id });
      }
      if (route.length === 4 && (method === 'PATCH' || method === 'DELETE')) {
        if (!/^[a-f0-9-]{36}$/i.test(route[3])) throw new HttpError(404, 'Teilnehmer nicht gefunden.');
        await membership(db, tripId, account.id, true);
        const matches = await db.query(`SELECT tp.*, p.user_id, p.display_name FROM trip_participants tp
          JOIN persons p ON p.id = tp.person_id WHERE tp.id=@id AND tp.trip_id=@trip`, { id: route[3], trip: tripId });
        if (!matches.length) throw new HttpError(404, 'Teilnehmer nicht gefunden.');
        const participant = matches[0];
        const admins = await db.query(`SELECT COUNT(*) AS count FROM trip_participants tp
          JOIN persons p ON p.id=tp.person_id WHERE tp.trip_id=@trip AND tp.role='admin' AND p.user_id IS NOT NULL`, { trip: tripId });
        if (participant.role === 'admin' && participant.user_id && Number(admins[0].count) <= 1 &&
            (method === 'DELETE' || body?.role === 'participant'))
          throw new HttpError(409, 'Die Reise benötigt mindestens einen Administrator mit Login.');
        if (method === 'DELETE') {
          await db.execute('DELETE FROM trip_participants WHERE id=@id AND trip_id=@trip', { id: participant.id, trip: tripId });
          return jsonResponse(200, { ok: true });
        }
        const trip = await tripExists(db, tripId);
        const name = text(body?.display_name ?? participant.display_name, 'Name', 180);
        const role = equal(body?.role ?? participant.role, ['admin', 'participant'], 'Rolle');
        // Promoting a name-only person does NOT grant account access. Role applies once linked safely.
        const arrival = body && Object.hasOwn(body, 'arrival_date') ? date(body.arrival_date, 'Anreise', true) : participant.arrival_date;
        const departure = body && Object.hasOwn(body, 'departure_date') ? date(body.departure_date, 'Abreise', true) : participant.departure_date;
        if ((arrival && arrival < trip.start_date) || (departure && departure > trip.end_date) ||
            (arrival && arrival > trip.end_date) || (departure && departure < trip.start_date) ||
            (arrival && departure && arrival > departure)) bad('Teilnahmezeitraum liegt ausserhalb der Reise.');
        await db.transaction(async (tx) => {
          await tx.execute('UPDATE persons SET display_name=@name WHERE id=@id', { name, id: participant.person_id });
          await tx.execute(`UPDATE trip_participants SET role=@role, arrival_date=@arrival,departure_date=@departure
            WHERE id=@id AND trip_id=@trip`, { role, arrival, departure, id: participant.id, trip: tripId });
        });
        return jsonResponse(200, { ok: true });
      }
    }
    throw new HttpError(404, 'Unbekannte API-Adresse.');
  } catch (error) {
    if (error instanceof HttpError) return jsonResponse(error.status, { error: error.message });
    throw error;
  }
}
module.exports = { handleRequest, HttpError };
